import * as fal from '@fal-ai/serverless-client';
import { getDb } from '../../lib/db';
import { getModelSchema } from '../../lib/modelSchema';
import { prepareInput, validateInput } from '../../lib/inputValidation';
import { extractImageOutputs, saveImageOutputs } from '../../lib/outputs';

const FAL_KEY = process.env.FAL_KEY;

if (FAL_KEY) {
  fal.config({ credentials: FAL_KEY });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const { model, input } = req.body || {};
  if (typeof model !== 'string' || !model.trim()) {
    return res.status(400).json({ error: { type: 'validation_error', message: 'model is required' } });
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return res.status(400).json({ error: { type: 'validation_error', message: 'input must be an object' } });
  }

  const db = getDb();
  const modelRow = db.prepare('SELECT endpoint_id, unavailable FROM models WHERE endpoint_id = ?').get(model);
  if (!modelRow) {
    return res.status(404).json({ error: { type: 'not_found', message: 'Model not found in catalog' } });
  }
  if (modelRow.unavailable) {
    return res.status(409).json({ error: { type: 'unavailable', message: 'Model is unavailable' } });
  }

  let schema;
  try {
    schema = await getModelSchema(model, { db });
  } catch (error) {
    return res.status(502).json({
      error: {
        type: 'schema_unavailable',
        message: error.message || 'Could not load the model schema',
      },
    });
  }

  const prepared = prepareInput(input, schema.document, schema.inputSchemaName);
  const validation = validateInput(prepared, schema.document, schema.inputSchemaName);
  if (!validation.valid) {
    return res.status(400).json({
      error: { type: 'validation_error', message: 'Input does not match the model schema' },
      errors: validation.errors,
    });
  }

  if (!FAL_KEY) {
    return res.status(500).json({
      error: { type: 'credentials', message: 'FAL_KEY is not configured on the server' },
    });
  }

  try {
    const result = await fal.subscribe(model, { input: prepared });
    const outputs = extractImageOutputs(result);

    if (outputs.length === 0) {
      return res.status(502).json({
        error: { type: 'provider_error', message: 'The model returned no image outputs' },
      });
    }

    const saved = await saveImageOutputs(outputs, { model });
    if (saved.images.length === 0) {
      return res.status(502).json({
        error: {
          type: 'provider_error',
          message: 'The provider returned images but none could be saved',
        },
        warnings: saved.warnings,
      });
    }

    return res.status(200).json({
      message: 'Image generated and saved!',
      imageUrl: saved.images[0].url,
      images: saved.images,
      warnings: saved.warnings,
    });
  } catch (error) {
    console.error('Error generating image:', error);
    return res.status(502).json({
      error: {
        type: 'provider_error',
        message: error.message || 'The provider request failed',
        providerStatus: error.status || error.statusCode || null,
      },
    });
  }
}
