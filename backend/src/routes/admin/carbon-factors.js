const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');
const { nowIso } = require('../../lib/dateUtils');

const router = express.Router();

router.get('/', verifyAdmin, async (req, res) => {
  try {
    const factors = (await db.getAll('carbon_factors')).sort((a, b) => {
      const cmp = String(a.category || '').localeCompare(String(b.category || ''));
      return cmp !== 0 ? cmp : String(a.fuel_or_source_type || '').localeCompare(String(b.fuel_or_source_type || ''));
    });
    res.json(factors);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch carbon factors' });
  }
});

router.post('/', verifyAdmin, async (req, res) => {
  try {
    const { category, fuel_or_source_type, factor_value, unit } = req.body;
    if (!category || !fuel_or_source_type || factor_value === undefined || !unit) {
      return res.status(400).json({ error: 'category, fuel_or_source_type, factor_value, unit required' });
    }

    const existing = await db.findMany('carbon_factors', 'category', category);
    if (existing.some((f) => f.fuel_or_source_type === fuel_or_source_type)) {
      return res.status(409).json({ error: 'Factor already exists for this category/source' });
    }

    const val = parseFloat(factor_value);
    const created = await db.insert('carbon_factors', {
      category,
      fuel_or_source_type,
      factor_value: val,
      unit,
      updated_at: nowIso(),
    });
    res.status(201).json({ id: created.id, category, fuel_or_source_type, factor_value: val, unit });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create factor' });
  }
});

router.put('/:id', verifyAdmin, async (req, res) => {
  try {
    const { factor_value, unit } = req.body;
    if (factor_value === undefined) return res.status(400).json({ error: 'factor_value required' });
    const id = db.normalizeId(req.params.id);
    const existing = await db.getById('carbon_factors', id);
    if (!existing) return res.status(404).json({ error: 'Factor not found' });

    const updated = await db.update('carbon_factors', id, {
      factor_value: parseFloat(factor_value),
      unit: unit || existing.unit,
      updated_at: nowIso(),
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update factor' });
  }
});

router.delete('/:id', verifyAdmin, async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const deleted = await db.remove('carbon_factors', id);
    if (!deleted) return res.status(404).json({ error: 'Factor not found' });
    res.json({ message: 'Carbon factor deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete factor' });
  }
});

module.exports = router;
