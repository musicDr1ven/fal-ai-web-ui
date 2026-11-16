import { refreshCatalog } from '../../../lib/falModels';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  try {
    const result = await refreshCatalog();
    if (result.status === 'in_progress') {
      return res.status(202).json(result);
    }
    return res.status(200).json(result);
  } catch (error) {
    console.error('[models] refresh failed:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
}
