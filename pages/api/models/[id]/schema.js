import { getModelSchema, isValidEndpointId } from '../../../../lib/modelSchema';

function decodeEndpointId(value) {
  const raw = Array.isArray(value) ? value.join('/') : value;
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const endpointId = decodeEndpointId(req.query.id);
  if (!isValidEndpointId(endpointId)) {
    return res.status(400).json({ error: { type: 'invalid_endpoint', message: 'Invalid endpoint ID' } });
  }

  try {
    const schema = await getModelSchema(endpointId);
    return res.status(200).json(schema);
  } catch (error) {
    return res.status(error.status || 500).json({
      error: {
        type: error.code || 'schema_error',
        message: error.message || 'Failed to load schema',
      },
    });
  }
}
