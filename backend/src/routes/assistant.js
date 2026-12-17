const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const {
  getVerifiedAnalytics,
  generateAndSaveRecommendations,
  listRecommendations,
  updateRecommendationStatus,
  explainMonthlyReport,
  askSustainabilityQuestion,
  explainWhatIfScenario,
} = require('../lib/sustainabilityAssistant');

const router = express.Router();

// GET /api/assistant/analytics — Verified historical analytics & minimal summary
router.get('/analytics', verifyToken, async (req, res) => {
  try {
    const { month } = req.query;
    const data = await getVerifiedAnalytics(req.user.id, db, { month });
    res.json(data);
  } catch (err) {
    console.error('Assistant analytics error:', err);
    res.status(500).json({ error: 'Failed to compute sustainability analytics' });
  }
});

// POST /api/assistant/analyze — Generate, validate, and save structured AI recommendations
router.post('/analyze', verifyToken, async (req, res) => {
  try {
    const result = await generateAndSaveRecommendations(req.user.id, db);
    res.status(201).json(result);
  } catch (err) {
    console.error('Assistant analyze error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to generate AI recommendations' });
  }
});

// GET /api/assistant/recommendations — List saved recommendations with optional filters
router.get('/recommendations', verifyToken, async (req, res) => {
  try {
    const { status, priority, category } = req.query;
    const items = await listRecommendations(req.user.id, db, { status, priority, category });
    res.json({ recommendations: items });
  } catch (err) {
    console.error('List assistant recommendations error:', err);
    res.status(500).json({ error: 'Failed to load recommendations' });
  }
});

// PATCH /api/assistant/recommendations/:id/status — Accept, reject, start, complete, or reset
router.patch('/recommendations/:id/status', verifyToken, async (req, res) => {
  try {
    const { status, user_notes } = req.body || {};
    const updated = await updateRecommendationStatus(req.user.id, req.params.id, status, user_notes, db);
    res.json({ recommendation: updated });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update recommendation status' });
  }
});

// POST /api/assistant/monthly-report — Grounded explanation for a monthly sustainability report
router.post('/monthly-report', verifyToken, async (req, res) => {
  try {
    const { month } = req.body || {};
    const result = await explainMonthlyReport(req.user.id, month, db);
    res.json(result);
  } catch (err) {
    console.error('Assistant monthly report error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to explain monthly report' });
  }
});

// POST /api/assistant/ask — AI Q&A grounded in verified organization data
router.post('/ask', verifyToken, async (req, res) => {
  try {
    const { question } = req.body || {};
    const result = await askSustainabilityQuestion(req.user.id, question, db);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to answer question' });
  }
});

// POST /api/assistant/what-if — Backend-calculated what-if scenario + AI explanation
router.post('/what-if', verifyToken, async (req, res) => {
  try {
    const { scenario_type, percentage, category } = req.body || {};
    const result = await explainWhatIfScenario(
      req.user.id,
      { scenario_type, percentage, category },
      db
    );
    res.json(result);
  } catch (err) {
    console.error('Assistant what-if error:', err);
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to evaluate what-if scenario' });
  }
});

module.exports = router;
