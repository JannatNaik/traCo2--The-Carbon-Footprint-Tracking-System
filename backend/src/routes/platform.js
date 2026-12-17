const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { nowIso } = require('../lib/dateUtils');
const { computeOrganizationAnalytics } = require('../lib/sustainabilityAnalytics');
const {
  FUTURE_CAPABILITIES_REGISTRY,
  MARKETPLACE_CATALOG,
  getCarbonBudget,
  setCarbonBudget,
  computeCarbonForecast,
  computeDataQualityAndEsgReadiness,
  getPublicOrgProfile,
} = require('../lib/futureCapabilities');

const router = express.Router();

// GET /api/platform/capabilities
router.get('/capabilities', (req, res) => {
  res.json({ capabilities: FUTURE_CAPABILITIES_REGISTRY });
});

// GET /api/platform/public-profile/:orgId — Public organization sustainability profile
router.get('/public-profile/:orgId', async (req, res) => {
  try {
    const profile = await getPublicOrgProfile(req.params.orgId, db);
    if (!profile) return res.status(404).json({ error: 'Organization not found' });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load public organization profile' });
  }
});

// Protected routes
router.get('/carbon-budget', verifyToken, async (req, res) => {
  try {
    res.json(await getCarbonBudget(req.user.id, db));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load carbon budget' });
  }
});

router.put('/carbon-budget', verifyToken, async (req, res) => {
  try {
    res.json(await setCarbonBudget(req.user.id, req.body || {}, db));
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to save carbon budget' });
  }
});

router.get('/forecast', verifyToken, async (req, res) => {
  try {
    res.json(await computeCarbonForecast(req.user.id, db));
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute carbon forecast' });
  }
});

router.get('/data-quality', verifyToken, async (req, res) => {
  try {
    const data = await computeDataQualityAndEsgReadiness(req.user.id, db);
    res.json(data.data_quality);
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute data quality score' });
  }
});

router.get('/esg-readiness', verifyToken, async (req, res) => {
  try {
    const data = await computeDataQualityAndEsgReadiness(req.user.id, db);
    res.json(data.esg_readiness);
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute ESG readiness' });
  }
});

router.get('/hotspots', verifyToken, async (req, res) => {
  try {
    const analytics = await computeOrganizationAnalytics(req.user.id, db);
    res.json({ hotspots: analytics.category_breakdown.slice(0, 5) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load carbon hotspots' });
  }
});

router.get('/certificates', verifyToken, async (req, res) => {
  try {
    const data = await computeDataQualityAndEsgReadiness(req.user.id, db);
    res.json({
      eligible: data.esg_readiness.readiness_pct >= 60,
      readiness_pct: data.esg_readiness.readiness_pct,
      certificates: data.esg_readiness.readiness_pct >= 60
        ? [{ id: 'cert-esg-1', title: 'TraCO2 Verified Carbon Reporting Readiness', issued_at: nowIso() }]
        : [],
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load certificates' });
  }
});

router.get('/marketplace', verifyToken, (req, res) => {
  res.json({ items: MARKETPLACE_CATALOG });
});

// Suppliers (Scope 3)
router.get('/suppliers', verifyToken, async (req, res) => {
  try {
    const items = await db.findMany('suppliers', 'user_id', db.normalizeId(req.user.id));
    res.json({ suppliers: items });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load suppliers' });
  }
});

router.post('/suppliers', verifyToken, async (req, res) => {
  try {
    const { name, category, estimated_co2e_kg = 0, rating = 'B' } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Supplier name is required' });
    const created = await db.insert('suppliers', {
      user_id: db.normalizeId(req.user.id),
      name: String(name).trim(),
      category: category || 'Purchased Goods',
      estimated_co2e_kg: Number(estimated_co2e_kg) || 0,
      rating,
      created_at: nowIso(),
    });
    res.status(201).json({ supplier: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add supplier' });
  }
});

// Carbon Offset Records
router.get('/offsets', verifyToken, async (req, res) => {
  try {
    const items = await db.findMany('carbon_offsets', 'user_id', db.normalizeId(req.user.id));
    res.json({ offsets: items });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load carbon offsets' });
  }
});

router.post('/offsets', verifyToken, async (req, res) => {
  try {
    const { project_name, registry = 'Gold Standard', quantity_kg, retirement_date } = req.body || {};
    if (!project_name || !quantity_kg) {
      return res.status(400).json({ error: 'project_name and quantity_kg are required' });
    }
    const created = await db.insert('carbon_offsets', {
      user_id: db.normalizeId(req.user.id),
      project_name: String(project_name).trim(),
      registry,
      quantity_kg: Number(quantity_kg) || 0,
      retirement_date: retirement_date || nowIso().slice(0, 10),
      created_at: nowIso(),
    });
    res.status(201).json({ offset: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to record carbon offset' });
  }
});

module.exports = router;
