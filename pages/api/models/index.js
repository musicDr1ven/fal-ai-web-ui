import { getDb } from '../../../lib/db';
import { serializeModel } from '../../../lib/serialize';

const DEFAULT_PAGE_SIZE = 60;
const MAX_PAGE_SIZE = 100;
const MEDIA_TYPES = new Set(['image', 'video']);

function parsePositiveInt(value, fallback, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return max ? Math.min(parsed, max) : parsed;
}

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const db = getDb();
  const { category, q, selected } = req.query;
  const media = MEDIA_TYPES.has(String(req.query.media)) ? String(req.query.media) : null;
  const page = parsePositiveInt(req.query.page, 1);
  const pageSize = parsePositiveInt(req.query.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);

  const clauses = ['unavailable = 0'];
  const params = {};

  if (media) {
    clauses.push('media_type = @media');
    params.media = media;
  }

  if (category && String(category).trim()) {
    clauses.push('category = @category');
    params.category = String(category).trim();
  }

  if (q && String(q).trim()) {
    clauses.push('(title LIKE @q OR endpoint_id LIKE @q)');
    params.q = `%${String(q).trim()}%`;
  }

  if (String(selected) === '1') {
    clauses.push('is_selected = 1');
  }

  const where = clauses.join(' AND ');
  const offset = (page - 1) * pageSize;

  try {
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM models WHERE ${where}`).get(params);
    const rows = db
      .prepare(`
        SELECT * FROM models
        WHERE ${where}
        ORDER BY is_selected DESC, title COLLATE NOCASE ASC
        LIMIT @limit OFFSET @offset
      `)
      .all({ ...params, limit: pageSize, offset });

    // Categories follow the media filter so the drop-down only offers relevant ones.
    const categories = db
      .prepare(`
        SELECT category AS value, COUNT(*) AS count
        FROM models
        WHERE unavailable = 0 AND category IS NOT NULL AND category != ''
          ${media ? 'AND media_type = @media' : ''}
        GROUP BY category
        ORDER BY count DESC, category ASC
      `)
      .all(media ? { media } : {});

    const mediaCounts = { image: 0, video: 0 };
    for (const row of db
      .prepare('SELECT media_type, COUNT(*) AS count FROM models WHERE unavailable = 0 GROUP BY media_type')
      .all()) {
      if (row.media_type in mediaCounts) mediaCounts[row.media_type] = row.count;
    }

    return res.status(200).json({
      items: rows.map(serializeModel),
      total,
      page,
      pageSize,
      hasMore: offset + rows.length < total,
      categories,
      mediaCounts,
    });
  } catch (error) {
    console.error('[models] list failed:', error);
    return res.status(500).json({ message: 'Failed to load models' });
  }
}
