const express = require('express');
const db = require('../db');
const { getPublicGreenHub } = require('../lib/greenContent');

const router = express.Router();

// GET /api/green-hub/public — Publicly accessible Green Impact Stories & News
router.get('/public', async (req, res) => {
  try {
    const { category } = req.query;
    const data = await getPublicGreenHub({ category }, db);
    res.json(data);
  } catch (err) {
    console.error('Public green hub error:', err);
    res.status(500).json({ error: 'Failed to load Green Impact Stories & News' });
  }
});

module.exports = router;
