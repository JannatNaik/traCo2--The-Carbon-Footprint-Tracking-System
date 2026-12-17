const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');

const router = express.Router();

router.get('/', verifyAdmin, async (req, res) => {
  try {
    const [users, devices, records] = await Promise.all([
      db.getAll('users'),
      db.getAll('devices'),
      db.getAll('emission_records'),
    ]);

    const totalUsers = users.length;
    const activeUsers = users.filter((u) => u.is_active === 1).length;
    const totalDevices = devices.length;
    const activeDevices = devices.filter((d) => d.status === 'active').length;

    let totalCo2e = 0;
    let manualCo2e = 0;
    let hardwareCo2e = 0;
    for (const r of records) {
      const v = Number(r.co2e_kg || 0);
      totalCo2e += v;
      if (r.source === 'manual') manualCo2e += v;
      if (r.source === 'hardware') hardwareCo2e += v;
    }

    res.json({
      users: { total: totalUsers, active: activeUsers },
      devices: { total: totalDevices, active: activeDevices },
      emissions: {
        total_co2e: parseFloat(totalCo2e.toFixed(2)),
        manual_co2e: parseFloat(manualCo2e.toFixed(2)),
        hardware_co2e: parseFloat(hardwareCo2e.toFixed(2)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load admin dashboard' });
  }
});

module.exports = router;
