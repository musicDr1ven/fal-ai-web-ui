import fs from 'node:fs';
import path from 'node:path';
import * as fal from '@fal-ai/serverless-client';

const ALLOWED_NAME = /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|avif)$/i;
const CONTENT_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const { filename } = req.body || {};
  if (typeof filename !== 'string' || !ALLOWED_NAME.test(filename)) {
    return res.status(400).json({
      error: { type: 'invalid_filename', message: 'A valid output image filename is required' },
    });
  }

  const outputDir = path.resolve(process.cwd(), 'public', 'outputs');
  const target = path.resolve(outputDir, filename);
  if (!target.startsWith(`${outputDir}${path.sep}`)) {
    return res.status(400).json({
      error: { type: 'invalid_filename', message: 'Filename escapes the outputs directory' },
    });
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return res.status(404).json({
      error: { type: 'not_found', message: 'Output image not found' },
    });
  }

  const contentType = CONTENT_TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream';

  const apiKey = process.env.FAL_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: { type: 'credentials', message: 'FAL_KEY is not configured on the server' },
    });
  }

  try {
    const buffer = fs.readFileSync(target);
    fal.config({ credentials: apiKey });
    const url = await fal.storage.upload(new Blob([buffer], { type: contentType }));
    return res.status(200).json({ url });
  } catch (error) {
    console.error('Re-host failed:', error);
    return res.status(502).json({
      error: { type: 'storage_error', message: error.message || 'Could not reuse the image' },
    });
  }
}
