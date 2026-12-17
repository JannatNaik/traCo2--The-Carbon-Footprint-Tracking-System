const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');

const router = express.Router();

router.get('/', verifyAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const offset = (page - 1) * limit;

    const [hwRecords, users] = await Promise.all([
      db.findMany('emission_records', 'source', 'hardware'),
      db.getAll('users'),
    ]);

    const userMap = new Map(users.map((u) => [db.normalizeId(u.id), u]));
    const sorted = hwRecords
      .sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')))
      .map((er) => ({
        ...er,
        user_name: userMap.get(db.normalizeId(er.user_id))?.name || null,
      }));

    const total = sorted.length;
    const records = sorted.slice(offset, offset + limit);

    res.json({ page, limit, total, records });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch sensor data' });
  }
});

module.exports = router;
