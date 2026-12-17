const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');

const router = express.Router();

router.get('/', verifyAdmin, async (req, res) => {
  try {
    const [users, records] = await Promise.all([
      db.getAll('users'),
      db.getAll('emission_records'),
    ]);

    const statsByUser = new Map();
    for (const r of records) {
      const uid = db.normalizeId(r.user_id);
      const curr = statsByUser.get(uid) || { total_co2e: 0, record_count: 0 };
      curr.total_co2e += Number(r.co2e_kg || 0);
      curr.record_count += 1;
      statsByUser.set(uid, curr);
    }

    const result = users
      .map((u) => {
        const stats = statsByUser.get(db.normalizeId(u.id)) || { total_co2e: 0, record_count: 0 };
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          is_active: u.is_active,
          created_at: u.created_at,
          total_co2e: stats.total_co2e,
          record_count: stats.record_count,
        };
      })
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.get('/:id', verifyAdmin, async (req, res) => {
  try {
    const uid = db.normalizeId(req.params.id);
    const user = await db.getById('users', uid);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [profile, allRecords] = await Promise.all([
      db.getByKey('user_profile', uid),
      db.findMany('emission_records', 'user_id', uid),
    ]);

    const records = [...allRecords]
      .sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')))
      .slice(0, 50);

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      is_active: user.is_active,
      profile_pic_url: user.profile_pic_url || null,
      created_at: user.created_at,
      profile: profile || null,
      recent_records: records,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

router.patch('/:id/status', verifyAdmin, async (req, res) => {
  try {
    const { is_active } = req.body;
    if (is_active === undefined) return res.status(400).json({ error: 'is_active required' });
    const uid = db.normalizeId(req.params.id);
    const updated = await db.update('users', uid, { is_active: is_active ? 1 : 0 });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json({ message: `User ${is_active ? 'activated' : 'deactivated'}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user status' });
  }
});

module.exports = router;
