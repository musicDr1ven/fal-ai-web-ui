const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const IMAGE_EXTENSION = /\.(png|jpe?g|webp|avif|gif)$/i;
const VIDEO_EXTENSION = /\.(mp4|webm|mov|m4v)$/i;

const IMAGE_CONTENT_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

const VIDEO_CONTENT_TYPES = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
};

const OUTPUTS_DIR = path.join(process.cwd(), 'public', 'outputs');
const VIDEO_OUTPUTS_DIR = path.join(OUTPUTS_DIR, 'videos');

function urlPath(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function candidate(value, type, dataPrefix) {
  if (typeof value === 'string' && (value.startsWith('http') || value.startsWith(dataPrefix))) {
    return { url: value, type };
  }
  if (value && typeof value === 'object' && typeof value.url === 'string') {
    return {
      url: value.url,
      type,
      contentType: value.content_type || value.contentType || null,
    };
  }
  return null;
}

// Collects outputs from well-known keys first, then walks the result for any
// nested file whose content type or URL extension matches the media type.
function extractOutputs(result, { keys, contentTypePrefix, extension, type, dataPrefix }) {
  const outputs = [];
  const seen = new Set();

  const add = (item) => {
    if (!item || seen.has(item.url)) return;
    seen.add(item.url);
    outputs.push(item);
  };

  for (const { key, as } of keys) {
    const value = result?.[key];
    if (Array.isArray(value)) value.forEach((entry) => add(candidate(entry, as, dataPrefix)));
    else add(candidate(value, as, dataPrefix));
  }

  const visit = (node, depth = 0) => {
    if (!node || depth > 6) return;
    if (Array.isArray(node)) {
      node.forEach((entry) => visit(entry, depth + 1));
      return;
    }
    if (typeof node !== 'object') return;

    const url = node.url;
    const contentType = node.content_type || node.contentType;
    if (typeof url === 'string') {
      const matches = (typeof contentType === 'string' && contentType.startsWith(contentTypePrefix))
        || extension.test(urlPath(url));
      if (matches) add({ url, type, contentType: contentType || null });
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') visit(value, depth + 1);
    }
  };
  visit(result);

  return outputs;
}

function extractImageOutputs(result) {
  return extractOutputs(result, {
    keys: [
      { key: 'images', as: 'image' },
      { key: 'image', as: 'image' },
      { key: 'mask_image', as: 'mask' },
    ],
    contentTypePrefix: 'image/',
    extension: IMAGE_EXTENSION,
    type: 'image',
    dataPrefix: 'data:image/',
  });
}

function extractVideoOutputs(result) {
  return extractOutputs(result, {
    keys: [
      { key: 'videos', as: 'video' },
      { key: 'video', as: 'video' },
    ],
    contentTypePrefix: 'video/',
    extension: VIDEO_EXTENSION,
    type: 'video',
    dataPrefix: 'data:video/',
  });
}

function extensionFor(item, contentType, { kind, contentTypes, extension, fallback }) {
  const normalized = (contentType || '').split(';')[0].trim().toLowerCase();
  if (contentTypes[normalized]) return contentTypes[normalized];

  if (item.url.startsWith('data:')) {
    const match = item.url.match(/^data:([a-z]+)\/([a-z0-9.+-]+)/i);
    if (match && match[1].toLowerCase() === kind) {
      const subtype = match[2].toLowerCase();
      return contentTypes[`${kind}/${subtype}`] || (subtype === 'jpeg' ? 'jpg' : subtype);
    }
  }

  const match = urlPath(item.url).match(extension);
  return match ? match[1].toLowerCase().replace('jpeg', 'jpg') : fallback;
}

function slugFor(model) {
  return String(model || 'model')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'model';
}

async function saveOutputs(outputs, options) {
  const {
    dir,
    prefix,
    publicPath,
    model,
    fetchImpl = globalThis.fetch,
    extensionOptions,
    label,
  } = options;

  await fsp.mkdir(dir, { recursive: true });

  const modelSlug = slugFor(model);
  const timestamp = Date.now();
  const saved = [];
  const warnings = [];

  for (let index = 0; index < outputs.length; index += 1) {
    const item = outputs[index];
    let target = null;
    try {
      const response = await fetchImpl(item.url);
      if (!response.ok) {
        throw new Error(`download failed with HTTP ${response.status}`);
      }
      if (!response.body) throw new Error('download had no body');
      const contentType = response.headers.get('content-type') || item.contentType || '';

      const extension = extensionFor(item, contentType, extensionOptions);
      const suffix = index === 0 ? '' : `-${index}`;
      const filename = `${prefix}-${timestamp}${suffix}-${modelSlug}.${extension}`;
      target = path.join(dir, filename);

      // Stream to disk: video files can be tens of megabytes.
      await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(target));
      const { size } = await fsp.stat(target);
      if (size === 0) throw new Error('downloaded file was empty');

      saved.push({
        url: `${publicPath}/${filename}`,
        sourceUrl: item.url,
        type: item.type || label,
      });
    } catch (error) {
      if (target) await fsp.rm(target, { force: true }).catch(() => {});
      warnings.push(`Could not save ${item.type || label} output: ${error.message}`);
    }
  }

  return { saved, warnings };
}

async function saveImageOutputs(outputs, options = {}) {
  const { saved, warnings } = await saveOutputs(outputs, {
    ...options,
    dir: OUTPUTS_DIR,
    prefix: 'generated-image',
    publicPath: '/outputs',
    label: 'image',
    extensionOptions: {
      kind: 'image',
      contentTypes: IMAGE_CONTENT_TYPES,
      extension: IMAGE_EXTENSION,
      fallback: 'png',
    },
  });
  return { images: saved, warnings };
}

async function saveVideoOutputs(outputs, options = {}) {
  const { saved, warnings } = await saveOutputs(outputs, {
    ...options,
    dir: VIDEO_OUTPUTS_DIR,
    prefix: 'generated-video',
    publicPath: '/outputs/videos',
    label: 'video',
    extensionOptions: {
      kind: 'video',
      contentTypes: VIDEO_CONTENT_TYPES,
      extension: VIDEO_EXTENSION,
      fallback: 'mp4',
    },
  });
  return { videos: saved, warnings };
}

module.exports = {
  IMAGE_EXTENSION,
  VIDEO_EXTENSION,
  OUTPUTS_DIR,
  VIDEO_OUTPUTS_DIR,
  slugFor,
  extractImageOutputs,
  extractVideoOutputs,
  saveImageOutputs,
  saveVideoOutputs,
};
