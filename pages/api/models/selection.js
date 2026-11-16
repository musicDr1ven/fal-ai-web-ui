import { getDb } from '../../../lib/db';
import { serializeModel } from '../../../lib/serialize';

export default function handler(req, res) {
  if (req.method === 'GET') {
    const rows = getDb()
      .prepare(`
        SELECT * FROM models
        WHERE is_selected = 1 AND unavailable = 0
        ORDER BY title COLLATE NOCASE ASC
      `)
      .all();

    return res.status(200).json({ items: rows.map(serializeModel) });
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
