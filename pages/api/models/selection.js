import { getDb } from '../../../lib/db';
import { serializeModel } from '../../../lib/serialize';

export default function handler(req, res) {
  if (req.method === 'GET') {
    const rows = getDb()
      .prepare(`
        SELECT models.*, ratings.average AS rating_average, ratings.count AS rating_count
        FROM models
        LEFT JOIN (
          SELECT endpoint_id, AVG(rating) AS average, COUNT(rating) AS count
          FROM outputs
          WHERE rating IS NOT NULL
          GROUP BY endpoint_id
        ) AS ratings ON ratings.endpoint_id = models.endpoint_id
        WHERE models.is_selected = 1 AND models.unavailable = 0
        ORDER BY models.title COLLATE NOCASE ASC
      `)
      .all();

    return res.status(200).json({ items: rows.map(serializeModel) });
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
