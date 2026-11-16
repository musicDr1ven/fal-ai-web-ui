const fs = require('node:fs/promises');
const path = require('node:path');

const IMAGE_EXTENSION = /\.(png|jpe?g|webp|avif|gif)$/i;
const CONTENT_TYPE_EXTENSION = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

function urlPath(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function candidate(value, type = 'image') {
  if (typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:image/'))) {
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

function extractImageOutputs(result) {
  const outputs = [];
  const seen = new Set();

  const add = (item) => {
    if (!item || seen.has(item.url)) return;
    seen.add(item.url);
    outputs.push(item);
  };

  if (Array.isArray(result?.images)) {
    result.images.forEach((image) => add(candidate(image, 'image')));
  }
  add(candidate(result?.image, 'image'));
  add(candidate(result?.mask_image, 'mask'));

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
      const looksLikeImage = (typeof contentType === 'string' && contentType.startsWith('image/'))
        || IMAGE_EXTENSION.test(urlPath(url));
      if (looksLikeImage) {
        add({ url, type: 'image', contentType: contentType || null });
      }
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') visit(value, depth + 1);
    }
  };
  visit(result);

  return outputs;
}

function extensionFor(item, contentType) {
  const normalized = (contentType || '').split(';')[0].trim().toLowerCase();
  if (CONTENT_TYPE_EXTENSION[normalized]) return CONTENT_TYPE_EXTENSION[normalized];

  if (item.url.startsWith('data:')) {
    const match = item.url.match(/^data:image\/([a-z0-9.+-]+)/i);
    if (match) {
      const ext = match[1].toLowerCase();
      return ext === 'jpeg' ? 'jpg' : ext;
    }
  }

  const match = item.url.match(IMAGE_EXTENSION);
  return match ? match[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
}

async function saveImageOutputs(outputs, options = {}) {
  const outputDir = path.join(process.cwd(), 'public', 'outputs');
  await fs.mkdir(outputDir, { recursive: true });

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const modelSlug = String(options.model || 'model')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'model';
  const timestamp = Date.now();
  const images = [];
  const warnings = [];

  for (let index = 0; index < outputs.length; index += 1) {
    const item = outputs[index];
    try {
      const response = await fetchImpl(item.url);
      if (!response.ok) {
        throw new Error(`download failed with HTTP ${response.status}`);
      }
      const contentType = response.headers.get('content-type') || item.contentType || '';
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0) throw new Error('downloaded file was empty');

      const extension = extensionFor(item, contentType);
      const suffix = index === 0 ? '' : `-${index}`;
      const filename = `generated-image-${timestamp}${suffix}-${modelSlug}.${extension}`;
      await fs.writeFile(path.join(outputDir, filename), buffer);

      images.push({
        url: `/outputs/${filename}`,
        sourceUrl: item.url,
        type: item.type || 'image',
      });
    } catch (error) {
      warnings.push(`Could not save ${item.type || 'image'} output: ${error.message}`);
    }
  }

  return { images, warnings };
}

module.exports = {
  extractImageOutputs,
  saveImageOutputs,
};
