const express = require('express');
const db = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');
const {
  getLeaderboard,
  recomputeAndPersistLeaderboard,
  getOrganizationDVerdexBadges,
} = require('../lib/dVerdexLeaderboard');

const router = express.Router();

// GET /api/leaderboard/public — Public non-PII leaderboard for landing page (Module 13)
router.get('/public', async (req, res) => {
  try {
    const { period = 'monthly', category } = req.query;
    const data = await getLeaderboard({ period, category }, db);
    const safeEntries = data.leaderboard.slice(0, 10).map((e) => ({
      rank: e.rank,
      org_id: e.org_id,
      organization_name: e.organization_name,
      industry_sector: e.industry_sector,
      verification_tier: e.verification_tier,
      data_completeness_pct: e.data_completeness_pct,
      composite_score: e.composite_score,
      category_score: e.category_score,
      normalized_metrics: e.normalized_metrics,
      badges_earned: e.badges_earned,
    }));
    res.json({
      period: data.period,
      category: data.category,
      leaderboard: safeEntries,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load public leaderboard' });
  }
});

// GET /api/leaderboard — Read-only normalized leaderboard view (monthly or yearly)
router.get('/', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly', category, industry, verification_tier } = req.query;
    const data = await getLeaderboard(
      {
        period,
        category,
        industry,
        verification_tier,
        userId: req.user.id,
      },
      db
    );
    res.json(data);
  } catch (err) {
    console.error('Leaderboard error:', err);
    res.status(500).json({ error: 'Failed to load TraCO2 Leaderboard' });
  }
});

// GET /api/leaderboard/badges — D-Verdex badges for current organization
router.get('/badges', verifyToken, async (req, res) => {
  try {
    const badges = await getOrganizationDVerdexBadges(req.user.id, db);
    res.json({ badges });
  } catch (err) {
    console.error('Leaderboard badges error:', err);
    res.status(500).json({ error: 'Failed to load TraCO2 badges' });
  }
});

// POST /api/leaderboard/recompute — Authorized backend/admin process only
router.post('/recompute', verifyAdmin, async (req, res) => {
  try {
    const result = await recomputeAndPersistLeaderboard(db);
    res.json(result);
  } catch (err) {
    console.error('Leaderboard recompute error:', err);
    res.status(500).json({ error: 'Failed to recompute leaderboard scores' });
  }
});

module.exports = router;
