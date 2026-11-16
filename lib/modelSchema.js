const { getDb } = require('./db');

const OPENAPI_URL = 'https://fal.ai/api/openapi/queue/openapi.json';
const SCHEMA_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ENDPOINT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9._-]+)+$/i;

const inFlight = new Map();

function schemaError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function isValidEndpointId(endpointId) {
  return typeof endpointId === 'string' && ENDPOINT_ID_PATTERN.test(endpointId);
}

function refName(ref) {
  if (typeof ref !== 'string') return null;
  const parts = ref.split('/');
  const name = parts[parts.length - 1];
  return name || null;
}

function pickSchemaNames(document) {
  const paths = document.paths || {};
  let inputSchemaName = null;
  let outputSchemaName = null;

  for (const [path, operations] of Object.entries(paths)) {
    if (path.includes('/requests/')) continue;
    const post = operations?.post;
    if (!post) continue;
    const inputRef = post.requestBody?.content?.['application/json']?.schema?.$ref;
    if (!inputRef) continue;
    inputSchemaName = refName(inputRef);
    const outputRef = post.responses?.['200']?.content?.['application/json']?.schema?.$ref
      || post.responses?.['201']?.content?.['application/json']?.schema?.$ref;
    if (outputRef) outputSchemaName = refName(outputRef);
    if (inputSchemaName) break;
  }

  const schemaNames = Object.keys(document.components?.schemas || {});
  if (!inputSchemaName) inputSchemaName = schemaNames.find((name) => name.endsWith('Input')) || null;
  if (!outputSchemaName || !outputSchemaName.endsWith('Output')) {
    outputSchemaName = schemaNames.find((name) => name.endsWith('Output')) || outputSchemaName || null;
  }

  return { inputSchemaName, outputSchemaName };
}

async function fetchOpenApiDocument(endpointId, fetchImpl = globalThis.fetch) {
  const params = new URLSearchParams({ endpoint_id: endpointId });
  const response = await fetchImpl(`${OPENAPI_URL}?${params}`, {
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw schemaError(502, 'schema_unavailable', `OpenAPI request failed with HTTP ${response.status}`);
  }

  const document = await response.json();
  const { inputSchemaName, outputSchemaName } = pickSchemaNames(document);
  if (!inputSchemaName || !document.components?.schemas?.[inputSchemaName]) {
    throw schemaError(502, 'schema_unavailable', 'OpenAPI document has no usable input schema');
  }

  return { document, inputSchemaName, outputSchemaName };
}

function readCachedSchema(db, endpointId) {
  const row = db.prepare('SELECT * FROM model_schemas WHERE endpoint_id = ?').get(endpointId);
  if (!row) return null;
  try {
    return {
      endpointId,
      document: JSON.parse(row.document),
      inputSchemaName: row.input_schema_name,
      outputSchemaName: row.output_schema_name,
      fetchedAt: row.fetched_at,
    };
  } catch {
    return null;
  }
}

function persistSchema(db, endpointId, schema) {
  const fetchedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO model_schemas (endpoint_id, document, input_schema_name, output_schema_name, fetched_at)
    VALUES (@endpoint_id, @document, @input_schema_name, @output_schema_name, @fetched_at)
    ON CONFLICT(endpoint_id) DO UPDATE SET
      document = excluded.document,
      input_schema_name = excluded.input_schema_name,
      output_schema_name = excluded.output_schema_name,
      fetched_at = excluded.fetched_at
  `).run({
    endpoint_id: endpointId,
    document: JSON.stringify(schema.document),
    input_schema_name: schema.inputSchemaName,
    output_schema_name: schema.outputSchemaName || null,
    fetched_at: fetchedAt,
  });

  return fetchedAt;
}

function isFresh(fetchedAt) {
  const timestamp = Date.parse(fetchedAt);
  if (!Number.isFinite(timestamp)) return false;
  return Date.now() - timestamp < SCHEMA_TTL_MS;
}

async function fetchAndCacheSchema(db, endpointId, fetchImpl) {
  const schema = await fetchOpenApiDocument(endpointId, fetchImpl);
  const fetchedAt = persistSchema(db, endpointId, schema);
  return {
    endpointId,
    document: schema.document,
    inputSchemaName: schema.inputSchemaName,
    outputSchemaName: schema.outputSchemaName,
    fetchedAt,
    stale: false,
  };
}

async function getModelSchema(endpointId, options = {}) {
  if (!isValidEndpointId(endpointId)) {
    throw schemaError(400, 'invalid_endpoint', 'Invalid endpoint ID');
  }

  const db = options.db || getDb();
  const model = db.prepare('SELECT endpoint_id, unavailable FROM models WHERE endpoint_id = ?').get(endpointId);
  if (!model) {
    throw schemaError(404, 'not_found', 'Model not found in catalog');
  }
  if (model.unavailable) {
    throw schemaError(409, 'unavailable', 'Model is unavailable');
  }

  const cached = readCachedSchema(db, endpointId);
  if (cached && !options.forceRefresh && isFresh(cached.fetchedAt)) {
    return { ...cached, stale: false };
  }

  if (inFlight.has(endpointId)) {
    return inFlight.get(endpointId);
  }

  const promise = (async () => {
    try {
      return await fetchAndCacheSchema(db, endpointId, options.fetchImpl);
    } catch (error) {
      if (cached) {
        return { ...cached, stale: true, warning: error.message };
      }
      throw error;
    }
  })();

  inFlight.set(endpointId, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(endpointId);
  }
}

module.exports = {
  SCHEMA_TTL_MS,
  isValidEndpointId,
  pickSchemaNames,
  getModelSchema,
};
