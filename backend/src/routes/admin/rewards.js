const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');

const router = express.Router();

// Badges
router.get('/badges', verifyAdmin, async (req, res) => {
  try {
    res.json(await db.getAll('badges'));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch badges' });
  }
});

router.post('/badges', verifyAdmin, async (req, res) => {
  try {
    const { name, description, icon, criteria_type, criteria_value } = req.body;
    if (!name || !criteria_type || criteria_value === undefined) {
      return res.status(400).json({ error: 'name, criteria_type, criteria_value required' });
    }
    const created = await db.insert('badges', {
      name,
      description: description || null,
      icon: icon || null,
      criteria_type,
      criteria_value: parseFloat(criteria_value),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create badge' });
  }
});

router.put('/badges/:id', verifyAdmin, async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const { name, description, icon, criteria_type, criteria_value } = req.body;
    const patch = {};
    if (name !== undefined) patch.name = name;
    if (description !== undefined) patch.description = description;
    if (icon !== undefined) patch.icon = icon;
    if (criteria_type !== undefined) patch.criteria_type = criteria_type;
    if (criteria_value !== undefined) patch.criteria_value = parseFloat(criteria_value);

    const updated = await db.update('badges', id, patch);
    if (!updated) return res.status(404).json({ error: 'Badge not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update badge' });
  }
});

router.delete('/badges/:id', verifyAdmin, async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const deleted = await db.remove('badges', id);
    if (!deleted) return res.status(404).json({ error: 'Badge not found' });
    res.json({ message: 'Badge deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete badge' });
  }
});

// Challenges
router.get('/challenges', verifyAdmin, async (req, res) => {
  try {
    const challenges = (await db.getAll('challenges')).sort((a, b) =>
      String(b.start_date || '').localeCompare(String(a.start_date || ''))
    );
    res.json(challenges);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch challenges' });
  }
});

router.post('/challenges', verifyAdmin, async (req, res) => {
  try {
    const { title, description, start_date, end_date, reward_credits, target_co2e_kg } = req.body;
    if (!title || target_co2e_kg === undefined) {
      return res.status(400).json({ error: 'title and target_co2e_kg required' });
    }
    const created = await db.insert('challenges', {
      title,
      description: description || null,
      start_date: start_date || null,
      end_date: end_date || null,
      reward_credits: reward_credits || 0,
      target_co2e_kg: parseFloat(target_co2e_kg),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create challenge' });
  }
});

router.put('/challenges/:id', verifyAdmin, async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const { title, description, start_date, end_date, reward_credits, target_co2e_kg } = req.body;
    const patch = {};
    if (title !== undefined) patch.title = title;
    if (description !== undefined) patch.description = description;
    if (start_date !== undefined) patch.start_date = start_date;
    if (end_date !== undefined) patch.end_date = end_date;
    if (reward_credits !== undefined) patch.reward_credits = reward_credits;
    if (target_co2e_kg !== undefined) patch.target_co2e_kg = parseFloat(target_co2e_kg);

    const updated = await db.update('challenges', id, patch);
    if (!updated) return res.status(404).json({ error: 'Challenge not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update challenge' });
  }
});

router.delete('/challenges/:id', verifyAdmin, async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const deleted = await db.remove('challenges', id);
    if (!deleted) return res.status(404).json({ error: 'Challenge not found' });
    res.json({ message: 'Challenge deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete challenge' });
  }
});

module.exports = router;
