const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

function sortFactors(list) {
  return [...list].sort((a, b) => {
    const catCmp = String(a.category || '').localeCompare(String(b.category || ''));
    if (catCmp !== 0) return catCmp;
    return String(a.fuel_or_source_type || '').localeCompare(String(b.fuel_or_source_type || ''));
  });
}

// GET /api/emission-factors
router.get('/', verifyToken, async (req, res) => {
  try {
    const { category, scope } = req.query;
    let factors = await db.getAll('carbon_factors');
    if (category) factors = factors.filter((f) => f.category === category);
    if (scope) factors = factors.filter((f) => f.scope === scope);
    res.json(sortFactors(factors));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch emission factors' });
  }
});

// GET /api/emission-factors/grouped
router.get('/grouped', verifyToken, async (req, res) => {
  try {
    const factors = sortFactors(await db.getAll('carbon_factors'));
    const grouped = {};
    for (const f of factors) {
      if (!grouped[f.category]) grouped[f.category] = [];
      grouped[f.category].push(f);
    }
    res.json(grouped);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch emission factors' });
  }
});

module.exports = router;
