const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');

const router = express.Router();

router.get('/', verifyAdmin, async (req, res) => {
  try {
    const [devices, users] = await Promise.all([
      db.getAll('devices'),
      db.getAll('users'),
    ]);
    const userMap = new Map(users.map((u) => [db.normalizeId(u.id), u]));

    const enriched = devices
      .map((d) => {
        const u = userMap.get(db.normalizeId(d.user_id));
        return {
          ...d,
          user_name: u?.name || null,
          user_email: u?.email || null,
        };
      })
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch devices' });
  }
});

router.patch('/:id', verifyAdmin, async (req, res) => {
  try {
    const { user_id, status } = req.body;
    const deviceId = db.normalizeId(req.params.id);
    const patch = {};
    if (user_id !== undefined) patch.user_id = db.normalizeId(user_id);
    if (status !== undefined) patch.status = status;

    const device = await db.update('devices', deviceId, patch);
    if (!device) return res.status(404).json({ error: 'Device not found' });
    res.json(device);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update device' });
  }
});

module.exports = router;
