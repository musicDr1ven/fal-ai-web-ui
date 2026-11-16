import * as fal from '@fal-ai/serverless-client';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '14mb',
    },
  },
};

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8
    && buffer[0] === 0x89
    && buffer[1] === 0x50
    && buffer[2] === 0x4e
    && buffer[3] === 0x47
    && buffer[4] === 0x0d
    && buffer[5] === 0x0a
    && buffer[6] === 0x1a
    && buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const { contentType, data } = req.body || {};
  if (!ALLOWED_TYPES[contentType]) {
    return res.status(415).json({
      error: {
        type: 'unsupported_type',
        message: 'Only JPEG, PNG, and WebP images are supported',
      },
    });
  }
  if (typeof data !== 'string' || data.length === 0) {
    return res.status(400).json({
      error: { type: 'invalid_upload', message: 'Base64 image data is required' },
    });
  }

  let buffer;
  try {
    buffer = Buffer.from(data, 'base64');
  } catch {
    return res.status(400).json({
      error: { type: 'invalid_upload', message: 'Image data is not valid base64' },
    });
  }

  if (buffer.length === 0) {
    return res.status(400).json({
      error: { type: 'invalid_upload', message: 'Image data is empty' },
    });
  }
  if (buffer.length > MAX_BYTES) {
    return res.status(413).json({
      error: {
        type: 'too_large',
        message: `Image is larger than the ${Math.floor(MAX_BYTES / (1024 * 1024))} MB limit`,
      },
    });
  }

  const detected = detectImageType(buffer);
  if (!detected || detected !== contentType) {
    return res.status(415).json({
      error: {
        type: 'unsupported_type',
        message: 'File contents do not match a supported image type',
      },
    });
  }

  const apiKey = process.env.FAL_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: { type: 'credentials', message: 'FAL_KEY is not configured on the server' },
    });
  }

  try {
    fal.config({ credentials: apiKey });
    const url = await fal.storage.upload(new Blob([buffer], { type: detected }));
    return res.status(200).json({ url });
  } catch (error) {
    console.error('Upload failed:', error);
    return res.status(502).json({
      error: { type: 'storage_error', message: error.message || 'Could not upload the image' },
    });
  }
}
