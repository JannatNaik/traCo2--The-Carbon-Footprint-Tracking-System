const express = require('express');
const path = require('path');
const { PUBLIC_FOLDERS, loadStoredFile, sanitizeSegment } = require('../lib/objectStorage');

const router = express.Router();

const EXT_CONTENT_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

// GET /api/files/public/:folder/:filename — Serves ONLY intentionally public assets (avatars, logos, green)
router.get('/public/:folder/:filename', async (req, res) => {
  try {
    const folder = String(req.params.folder || '');
    if (!PUBLIC_FOLDERS.has(folder)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const safeName = sanitizeSegment(req.params.filename);
    const loaded = await loadStoredFile({ folder, filename: safeName });
    if (!loaded) return res.status(404).json({ error: 'File not found' });

    const ext = path.extname(safeName).toLowerCase();
    res.setHeader('Content-Type', loaded.contentType || EXT_CONTENT_TYPES[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(loaded.buffer);
  } catch (err) {
    res.status(400).json({ error: 'Invalid file request' });
  }
});

module.exports = router;
