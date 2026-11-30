import { getDb } from '../../lib/db';
import { getRatings, reconcileOutputs, setRating } from '../../lib/outputRatings';

const ERRORS = {
  invalid: [400, 'invalid_rating', 'rating must be an integer from 1 to 5, or null to clear'],
  not_found: [404, 'not_found', 'No saved output has that URL'],
  unattributed: [409, 'model_unknown', 'The model for this output is unknown, so it cannot be rated'],
};

export default function handler(req, res) {
  const db = getDb();

  if (req.method === 'GET') {
    try {
      reconcileOutputs(db);
      return res.status(200).json(getRatings(db));
    } catch (error) {
      console.error('[ratings] load failed:', error);
      return res.status(500).json({ error: { type: 'server_error', message: 'Failed to load ratings' } });
    }
  }

  if (req.method === 'PUT') {
    const { url, rating } = req.body || {};
    if (typeof url !== 'string' || !url.startsWith('/outputs/')) {
      return res.status(400).json({ error: { type: 'invalid_url', message: 'url must be a saved output path' } });
    }
    const result = setRating(db, url, rating);
    if (result.status !== 'ok') {
      const [status, type, message] = ERRORS[result.status];
      return res.status(status).json({ error: { type, message } });
    }
    return res.status(200).json({ output: result.output, model: result.model });
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
