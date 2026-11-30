const { getDb } = require('./db');

const CATALOG_URL = 'https://fal.ai/api/models';
const PRICING_URL = 'https://api.fal.ai/v1/models/pricing';
const PRICING_BATCH_SIZE = 50;
const PAGE_SIZE = 40;
const DEFAULT_THROTTLE_MS = 250;
const MAX_RETRIES = 3;
const LOCK_TTL_MS = 10 * 60 * 1000;

let activeRefresh = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowIso() {
  return new Date().toISOString();
}

async function requestJson(url, options = {}) {
  const {
    headers = {},
    fetchImpl = globalThis.fetch,
    retries = MAX_RETRIES,
    timeoutMs = 30000,
  } = options;

  for (let attempt = 0; ; attempt += 1) {
    const response = await fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status === 429 && attempt < retries) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : Math.min(1000 * 2 ** attempt, 8000);
      await sleep(waitMs);
      continue;
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      const error = new Error(`HTTP ${response.status} for ${url}${body ? `: ${body.slice(0, 200)}` : ''}`);
      error.status = response.status;
      throw error;
    }

    return response.json();
  }
}

async function fetchPage(page, options = {}) {
  const params = new URLSearchParams({
    page: String(page),
    size: String(options.size || PAGE_SIZE),
  });
  const data = await requestJson(`${CATALOG_URL}?${params}`, options);
  return {
    items: Array.isArray(data.items) ? data.items : [],
    page: data.page || page,
    size: data.size || options.size || PAGE_SIZE,
    pages: data.pages || 1,
    total: data.total || 0,
  };
}

function discoveryTags(item) {
  return item?.discovery?.tags || [];
}

function discoveryTasks(item) {
  return item?.discovery?.tasks || [];
}

function isGenerationModel(item) {
  if (!item || !item.id) return false;
  const tags = discoveryTags(item);
  if (!tags.includes('output:image') && !tags.includes('output:video')) return false;
  if (item.status && item.status !== 'public') return false;
  if (item.removed) return false;
  if (item.kind === 'training') return false;
  const tasks = discoveryTasks(item);
  if (tasks.includes('training') || tasks.includes('task:train-model')) return false;
  return true;
}

// Video wins when an endpoint advertises both, since the video is its primary deliverable.
function mediaTypeOf(item) {
  return discoveryTags(item).includes('output:video') ? 'video' : 'image';
}

function outputModalities(item) {
  const modalities = discoveryTags(item)
    .filter((tag) => tag.startsWith('output:'))
    .map((tag) => tag.slice('output:'.length));
  return Array.from(new Set(modalities));
}

function normalizeModel(item, price) {
  const tags = Array.from(new Set([
    ...discoveryTags(item),
    ...(Array.isArray(item.tags) ? item.tags : []),
  ]));

  return {
    endpoint_id: item.id,
    title: item.title || item.id,
    description: item.shortDescription || item.description || null,
    category: item.category || null,
    tasks: JSON.stringify(discoveryTasks(item)),
    tags: JSON.stringify(tags),
    output_modalities: JSON.stringify(outputModalities(item)),
    media_type: mediaTypeOf(item),
    lab: item.discovery?.lab || item.modelLab || null,
    family: item.modelFamily || item.discovery?.family || null,
    hosting: item.hostingType || item.discovery?.hosting || null,
    thumbnail_url: item.thumbnailUrl || null,
    model_url: item.modelUrl || `https://fal.run/${item.id}`,
    license_type: item.licenseType || null,
    status: item.status || null,
    pricing_text: item.pricingInfoOverride || null,
    unit_price: price && Number.isFinite(price.unit_price) ? price.unit_price : null,
    price_unit: price?.unit || null,
    currency: price?.currency || null,
  };
}

async function fetchCatalog(options = {}) {
  const delayMs = options.delayMs ?? Number(process.env.FAL_CATALOG_THROTTLE_MS ?? DEFAULT_THROTTLE_MS);
  const collected = [];
  let pagesFetched = 0;
  let total = 0;
  let first;

  try {
    first = await fetchPage(1, options);
  } catch (error) {
    return { items: [], pages: 0, pagesFetched: 0, total: 0, partial: true, error: error.message };
  }

  collected.push(...first.items);
  pagesFetched = 1;
  total = first.total;

  if (typeof options.onProgress === 'function') {
    options.onProgress({ page: 1, pages: first.pages, total });
  }

  try {
    for (let page = 2; page <= first.pages; page += 1) {
      if (delayMs > 0) await sleep(delayMs);
      const next = await fetchPage(page, options);
      collected.push(...next.items);
      pagesFetched = page;
      if (typeof options.onProgress === 'function') {
        options.onProgress({ page, pages: first.pages, total: first.total });
      }
    }
    return { items: collected, pages: first.pages, pagesFetched, total, partial: false };
  } catch (error) {
    return {
      items: collected,
      pages: first.pages,
      pagesFetched,
      total,
      partial: true,
      error: error.message,
    };
  }
}

async function fetchPricing(options = {}) {
  const apiKey = options.apiKey || process.env.FAL_KEY;
  if (!apiKey) {
    return { status: 'skipped', prices: new Map() };
  }

  // The pricing endpoint rejects requests without endpoint_id, so prices are
  // fetched in batches of repeated endpoint_id query parameters.
  const endpointIds = Array.from(new Set(options.endpointIds || [])).filter(Boolean);
  if (endpointIds.length === 0) {
    return { status: 'applied', prices: new Map() };
  }

  const delayMs = options.delayMs ?? Number(process.env.FAL_CATALOG_THROTTLE_MS ?? DEFAULT_THROTTLE_MS);
  const prices = new Map();
  let requests = 0;

  // The pricing endpoint returns 404 when any requested endpoint has no price,
  // so a failing batch is bisected until the priced endpoints are isolated.
  const collect = async (ids) => {
    if (requests > 0 && delayMs > 0) await sleep(delayMs);
    requests += 1;

    const params = new URLSearchParams();
    for (const endpointId of ids) params.append('endpoint_id', endpointId);

    let data;
    try {
      data = await requestJson(`${PRICING_URL}?${params}`, {
        fetchImpl: options.fetchImpl,
        headers: { Authorization: `Key ${apiKey}` },
      });
    } catch (error) {
      if (error.status === 404 && ids.length > 1) {
        const middle = Math.ceil(ids.length / 2);
        await collect(ids.slice(0, middle));
        await collect(ids.slice(middle));
        return;
      }
      if (error.status === 404) return;
      throw error;
    }

    for (const price of data.prices || []) {
      if (price?.endpoint_id) prices.set(price.endpoint_id, price);
    }
  };

  try {
    for (let start = 0; start < endpointIds.length; start += PRICING_BATCH_SIZE) {
      await collect(endpointIds.slice(start, start + PRICING_BATCH_SIZE));
    }
    return { status: 'applied', prices };
  } catch (error) {
    return { status: 'failed', prices, error: error.message };
  }
}

async function fetchAndStorePrice(db, endpointId, options = {}) {
  const result = await fetchPricing({ ...options, endpointIds: [endpointId] });
  if (result.status !== 'applied') return null;

  const price = result.prices.get(endpointId) || null;
  db.prepare(`
    UPDATE models
    SET unit_price = @unit_price, price_unit = @price_unit, currency = @currency, updated_at = @updated_at
    WHERE endpoint_id = @endpoint_id
  `).run({
    endpoint_id: endpointId,
    unit_price: price && Number.isFinite(price.unit_price) ? price.unit_price : null,
    price_unit: price?.unit || null,
    currency: price?.currency || null,
    updated_at: nowIso(),
  });

  return price;
}

function readLock(db) {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'refresh_lock'").get();
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

function acquireLock(db) {
  const existing = readLock(db);
  if (existing && Number.isFinite(existing.startedAt) && Date.now() - existing.startedAt < LOCK_TTL_MS) {
    return false;
  }
  db.prepare(`
    INSERT INTO meta (key, value) VALUES ('refresh_lock', @value)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run({ value: JSON.stringify({ startedAt: Date.now() }) });
  return true;
}

function releaseLock(db) {
  db.prepare("DELETE FROM meta WHERE key = 'refresh_lock'").run();
}

function setMeta(db, key, value) {
  db.prepare(`
    INSERT INTO meta (key, value) VALUES (@key, @value)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run({ key, value: String(value) });
}

async function runRefresh(db, options) {
  const startedAt = Date.now();
  const catalog = await fetchCatalog(options);

  // fal's pricing endpoint is tightly rate limited, so only selected models are
  // priced on refresh. Newly selected models are priced in the selection route.
  const selectedIds = db.prepare('SELECT endpoint_id FROM models WHERE is_selected = 1 AND unavailable = 0')
    .all()
    .map((row) => row.endpoint_id);
  const pricing = await fetchPricing({ ...options, endpointIds: selectedIds });

  const existing = new Set(
    db.prepare('SELECT endpoint_id FROM models').all().map((row) => row.endpoint_id)
  );

  const upsert = db.prepare(`
    INSERT INTO models (
      endpoint_id, title, description, category, tasks, tags, output_modalities,
      lab, family, hosting, thumbnail_url, model_url, license_type, status,
      unavailable, is_selected, unit_price, price_unit, currency, pricing_text,
      media_type, created_at, updated_at, last_seen_at
    ) VALUES (
      @endpoint_id, @title, @description, @category, @tasks, @tags, @output_modalities,
      @lab, @family, @hosting, @thumbnail_url, @model_url, @license_type, @status,
      0, 0, @unit_price, @price_unit, @currency, @pricing_text,
      @media_type, @now, @now, @now
    )
    ON CONFLICT(endpoint_id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      category = excluded.category,
      tasks = excluded.tasks,
      tags = excluded.tags,
      output_modalities = excluded.output_modalities,
      media_type = excluded.media_type,
      lab = excluded.lab,
      family = excluded.family,
      hosting = excluded.hosting,
      thumbnail_url = excluded.thumbnail_url,
      model_url = excluded.model_url,
      license_type = excluded.license_type,
      status = excluded.status,
      unavailable = 0,
      unit_price = CASE WHEN @applyPricing THEN excluded.unit_price ELSE models.unit_price END,
      price_unit = CASE WHEN @applyPricing THEN excluded.price_unit ELSE models.price_unit END,
      currency = CASE WHEN @applyPricing THEN excluded.currency ELSE models.currency END,
      pricing_text = excluded.pricing_text,
      updated_at = excluded.updated_at,
      last_seen_at = excluded.last_seen_at
  `);

  const seen = new Set();
  let added = 0;
  let updated = 0;
  const now = nowIso();
  const applyPricing = pricing.status === 'applied' ? 1 : 0;

  const write = db.transaction((itemsToWrite) => {
    for (const item of itemsToWrite) {
      if (!isGenerationModel(item)) continue;
      seen.add(item.id);
      const row = normalizeModel(item, applyPricing ? pricing.prices.get(item.id) : null);
      upsert.run({
        ...row,
        now,
        applyPricing,
      });
      if (existing.has(item.id)) updated += 1;
      else added += 1;
    }
  });
  write(catalog.items);

  let unavailable = 0;
  if (!catalog.partial) {
    const markUnavailable = db.transaction(() => {
      const rows = db.prepare('SELECT endpoint_id FROM models WHERE unavailable = 0').all();
      const update = db.prepare('UPDATE models SET unavailable = 1, updated_at = @now WHERE endpoint_id = @endpoint_id');
      for (const row of rows) {
        if (!seen.has(row.endpoint_id)) {
          update.run({ endpoint_id: row.endpoint_id, now });
          unavailable += 1;
        }
      }
    });
    markUnavailable();
  }

  setMeta(db, 'last_refresh_at', now);
  setMeta(db, 'last_refresh_duration_ms', String(Date.now() - startedAt));

  return {
    status: catalog.partial ? 'partial' : 'completed',
    added,
    updated,
    unavailable,
    total: seen.size,
    pages: catalog.pagesFetched,
    pricing: pricing.status,
    ...(pricing.error ? { pricingError: pricing.error } : {}),
    ...(catalog.error ? { error: catalog.error } : {}),
  };
}

async function refreshCatalog(options = {}) {
  if (activeRefresh) {
    return { status: 'in_progress' };
  }

  const db = options.db || getDb();
  if (!acquireLock(db)) {
    return { status: 'in_progress' };
  }

  activeRefresh = (async () => {
    try {
      return await runRefresh(db, options);
    } finally {
      releaseLock(db);
    }
  })();

  try {
    return await activeRefresh;
  } catch (error) {
    releaseLock(db);
    throw error;
  } finally {
    activeRefresh = null;
  }
}

module.exports = {
  CATALOG_URL,
  PAGE_SIZE,
  fetchPage,
  fetchCatalog,
  fetchPricing,
  fetchAndStorePrice,
  requestJson,
  isGenerationModel,
  isImageModel: isGenerationModel,
  normalizeModel,
  refreshCatalog,
};
