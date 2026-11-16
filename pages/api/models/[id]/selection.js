import { getDb } from '../../../../lib/db';
import { serializeModel } from '../../../../lib/serialize';
import { fetchAndStorePrice } from '../../../../lib/falModels';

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
  if (req.method !== 'PATCH') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const endpointId = decodeEndpointId(req.query.id);
  const { selected } = req.body || {};
  if (!endpointId || typeof selected !== 'boolean') {
    return res.status(400).json({ message: 'endpointId and boolean selected are required' });
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM models WHERE endpoint_id = ?').get(endpointId);
  if (!row) {
    return res.status(404).json({ message: 'Model not found' });
  }
  if (selected && row.unavailable) {
    return res.status(409).json({ message: 'Model is unavailable and cannot be selected' });
  }

  db.prepare('UPDATE models SET is_selected = ?, updated_at = ? WHERE endpoint_id = ?')
    .run(selected ? 1 : 0, new Date().toISOString(), row.endpoint_id);

  if (selected) {
    await fetchAndStorePrice(db, row.endpoint_id);
  }

  const updated = db.prepare('SELECT * FROM models WHERE endpoint_id = ?').get(row.endpoint_id);
  return res.status(200).json(serializeModel(updated));
}
