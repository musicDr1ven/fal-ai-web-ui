import fs from 'fs';
import { VIDEO_EXTENSION, VIDEO_OUTPUTS_DIR } from '../../lib/outputs';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  try {
    if (!fs.existsSync(VIDEO_OUTPUTS_DIR)) {
      return res.status(200).json({ videos: [] });
    }
    const videos = fs
      .readdirSync(VIDEO_OUTPUTS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && VIDEO_EXTENSION.test(entry.name))
      .map((entry) => entry.name);
    return res.status(200).json({ videos });
  } catch (error) {
    console.error('Error reading video outputs directory:', error);
    return res.status(500).json({ message: 'Failed to load videos' });
  }
}
