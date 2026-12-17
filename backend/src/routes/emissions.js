const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { calculateCO2e } = require('../lib/co2Calculator');
const { parsePdfBill } = require('../lib/pdfBillParser');
const { checkAndAwardBadges } = require('../lib/badgeChecker');
const { uploadBill } = require('../middleware/upload');
const { validateUploadedFile } = require('../lib/fileValidator');
const { storeUploadedFile, loadStoredFile } = require('../lib/objectStorage');
const { nowIso, toDateStr, daysAgoDateStr, isDateBetween, isDateOnOrAfter } = require('../lib/dateUtils');

const router = express.Router();

async function getFactorInfo(category, sourceType) {
  const factors = await db.findMany('carbon_factors', 'category', category);
  return factors.find((f) => f.fuel_or_source_type === sourceType) || null;
}

async function insertRecord(userId, category, source, value, unit, co2e_kg, opts = {}) {
  const uid = db.normalizeId(userId);
  const { sub_category, facility_id, emission_factor_id, scope, notes } = opts;
  const now = nowIso();
  const facId = facility_id ? db.normalizeId(facility_id) : null;

  const created = await db.insert('emission_records', {
    user_id: uid,
    category,
    source,
    value,
    unit,
    co2e_kg,
    recorded_at: now,
    sub_category: sub_category || null,
    facility_id: facId,
    emission_factor_id: emission_factor_id || null,
    scope: scope || null,
    notes: notes || null,
    updated_at: now,
  });

  await db.insert('emission_audit_log', {
    record_id: created.id,
    user_id: uid,
    action: 'create',
    old_values: null,
    new_values: JSON.stringify({
      category,
      source,
      value,
      unit,
      co2e_kg,
      sub_category: sub_category || null,
      facility_id: facId,
      scope: scope || null,
      notes: notes || null,
    }),
    created_at: now,
  });

  await checkAndAwardBadges(uid, db);
  return created.id;
}

// POST /api/emissions/electricity
router.post('/electricity', verifyToken, async (req, res) => {
  try {
    const { units, energy_source, period_days, facility_id, notes } = req.body;
    if (!units || !energy_source) return res.status(400).json({ error: 'units and energy_source required' });
    const val = parseFloat(units);
    const co2e_kg = await calculateCO2e('electricity', energy_source, val, db);
    const fi = await getFactorInfo('electricity', energy_source);
    const id = await insertRecord(req.user.id, 'electricity', 'manual', val, 'kWh', co2e_kg, {
      sub_category: energy_source,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'electricity', units: val, energy_source, co2e_kg, scope: fi?.scope, period_days });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/electricity/upload
router.post('/electricity/upload', verifyToken, (req, res) => {
  uploadBill.single('bill')(req, res, async (uploadErr) => {
    try {
      if (uploadErr) return res.status(400).json({ error: uploadErr.message || 'Bill upload failed' });
      if (!req.file) return res.status(400).json({ error: 'PDF file required' });
      const { energy_source } = req.body;
      if (!energy_source) return res.status(400).json({ error: 'energy_source required' });

      validateUploadedFile(req.file, 'pdf');
      const parsed = await parsePdfBill(req.file.buffer);
      const units = parsed.electricity_units;
      if (!units) return res.status(422).json({ error: 'Could not extract units from PDF' });

      const co2e_kg = await calculateCO2e('electricity', energy_source, units, db);
      const fi = await getFactorInfo('electricity', energy_source);

      // Persist bill privately only after validation & parsing succeed
      let billRef = null;
      const uid = db.normalizeId(req.user.id);
      const stored = await storeUploadedFile({
        folder: 'bills',
        filename: `bill_${uid}_${Date.now()}.pdf`,
        buffer: req.file.buffer,
        mimeType: 'application/pdf',
      });
      const billRecord = await db.insert('private_bills', {
        user_id: uid,
        filename: stored.filename,
        original_name: req.file.originalname || 'bill.pdf',
        blob_url: stored.blob_url || null,
        created_at: nowIso(),
      });
      billRef = billRecord.id;

      const id = await insertRecord(req.user.id, 'electricity', 'manual', units, 'kWh', co2e_kg, {
        sub_category: energy_source,
        emission_factor_id: fi?.id,
        scope: fi?.scope,
        notes: 'Extracted from PDF bill',
      });
      res.status(201).json({
        id,
        category: 'electricity',
        units,
        energy_source,
        co2e_kg,
        scope: fi?.scope,
        extracted_from_pdf: true,
        bill_id: billRef,
        bill_download_url: billRef ? `/api/emissions/bills/${billRef}/download` : null,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });
});

// GET /api/emissions/bills/:id/download — Authenticated, owner-checked bill download
router.get('/bills/:id/download', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const billId = db.normalizeId(req.params.id);
    const bill = await db.getById('private_bills', billId);
    if (!bill || db.normalizeId(bill.user_id) !== uid) {
      return res.status(404).json({ error: 'Bill not found' });
    }
    const loaded = await loadStoredFile({
      folder: 'bills',
      filename: bill.filename,
      blob_url: bill.blob_url,
    });
    if (!loaded) return res.status(404).json({ error: 'Stored bill file not found' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${bill.filename}"`);
    res.send(loaded.buffer);
  } catch (err) {
    res.status(500).json({ error: 'Failed to download bill' });
  }
});

// POST /api/emissions/transport
router.post('/transport', verifyToken, async (req, res) => {
  try {
    let { vehicle_type, fuel_type, distance_km, mileage_kmpl, facility_id, notes } = req.body;
    if (!fuel_type || !distance_km) return res.status(400).json({ error: 'fuel_type and distance_km required' });
    if (!mileage_kmpl) {
      const profile = await db.getByKey('user_profile', db.normalizeId(req.user.id));
      mileage_kmpl = profile?.vehicle_mileage_kmpl || 15;
      if (!fuel_type) fuel_type = profile?.fuel_type || 'petrol';
      if (!vehicle_type) vehicle_type = profile?.vehicle_type || 'Car';
    }
    const dist = parseFloat(distance_km);
    const mileage = parseFloat(mileage_kmpl);
    const liters = dist / mileage;
    const co2e_kg = await calculateCO2e('transport', fuel_type, liters, db);
    const fi = await getFactorInfo('transport', fuel_type);
    const id = await insertRecord(req.user.id, 'transport', 'manual', dist, 'km', co2e_kg, {
      sub_category: fuel_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({
      id,
      category: 'transport',
      vehicle_type,
      fuel_type,
      distance_km: dist,
      mileage_kmpl: mileage,
      liters_burned: parseFloat(liters.toFixed(2)),
      co2e_kg,
      scope: fi?.scope,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/food
router.post('/food', verifyToken, async (req, res) => {
  try {
    let { diet_type, days, facility_id, notes } = req.body;
    if (!days) return res.status(400).json({ error: 'days required' });
    if (!diet_type) {
      const profile = await db.getByKey('user_profile', db.normalizeId(req.user.id));
      diet_type = profile?.diet_type || 'mixed';
    }
    const val = parseFloat(days);
    const co2e_kg = await calculateCO2e('food', diet_type, val, db);
    const fi = await getFactorInfo('food', diet_type);
    const id = await insertRecord(req.user.id, 'food', 'manual', val, 'days', co2e_kg, {
      sub_category: diet_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'food', diet_type, days: val, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/waste
router.post('/waste', verifyToken, async (req, res) => {
  try {
    const { waste_type, quantity_kg, facility_id, notes } = req.body;
    if (!waste_type || !quantity_kg) return res.status(400).json({ error: 'waste_type and quantity_kg required' });
    const val = parseFloat(quantity_kg);
    const co2e_kg = await calculateCO2e('waste', waste_type, val, db);
    const fi = await getFactorInfo('waste', waste_type);
    const id = await insertRecord(req.user.id, 'waste', 'manual', val, 'kg', co2e_kg, {
      sub_category: waste_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'waste', waste_type, quantity_kg: val, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/water
router.post('/water', verifyToken, async (req, res) => {
  try {
    const { liters, water_type, facility_id, notes } = req.body;
    if (!liters) return res.status(400).json({ error: 'liters required' });
    const source = water_type || 'tap';
    const val = parseFloat(liters);
    const co2e_kg = await calculateCO2e('water', source, val, db);
    const fi = await getFactorInfo('water', source);
    const id = await insertRecord(req.user.id, 'water', 'manual', val, 'L', co2e_kg, {
      sub_category: source,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'water', liters: val, water_type: source, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/fuel — Stationary fuel consumption (Scope 1)
router.post('/fuel', verifyToken, async (req, res) => {
  try {
    const { fuel_type, quantity, unit, facility_id, notes } = req.body;
    if (!fuel_type || !quantity) return res.status(400).json({ error: 'fuel_type and quantity required' });
    const val = parseFloat(quantity);
    const co2e_kg = await calculateCO2e('fuel', fuel_type, val, db);
    const fi = await getFactorInfo('fuel', fuel_type);
    const id = await insertRecord(req.user.id, 'fuel', 'manual', val, unit || 'L', co2e_kg, {
      sub_category: fuel_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'fuel', fuel_type, quantity: val, unit: unit || 'L', co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/vehicle — Fleet vehicle emissions (Scope 1)
router.post('/vehicle', verifyToken, async (req, res) => {
  try {
    const { vehicle_fuel, distance_km, mileage_kmpl, facility_id, notes } = req.body;
    if (!vehicle_fuel || !distance_km || !mileage_kmpl) {
      return res.status(400).json({ error: 'vehicle_fuel, distance_km and mileage_kmpl required' });
    }
    const dist = parseFloat(distance_km);
    const mileage = parseFloat(mileage_kmpl);
    const liters = dist / mileage;
    const co2e_kg = await calculateCO2e('vehicle', vehicle_fuel, liters, db);
    const fi = await getFactorInfo('vehicle', vehicle_fuel);
    const id = await insertRecord(req.user.id, 'vehicle', 'manual', dist, 'km', co2e_kg, {
      sub_category: vehicle_fuel,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'vehicle', vehicle_fuel, distance_km: dist, mileage_kmpl: mileage, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/manufacturing — Process emissions (Scope 1)
router.post('/manufacturing', verifyToken, async (req, res) => {
  try {
    const { process_type, quantity_kg, facility_id, notes } = req.body;
    if (!process_type || !quantity_kg) return res.status(400).json({ error: 'process_type and quantity_kg required' });
    const val = parseFloat(quantity_kg);
    const co2e_kg = await calculateCO2e('manufacturing', process_type, val, db);
    const fi = await getFactorInfo('manufacturing', process_type);
    const id = await insertRecord(req.user.id, 'manufacturing', 'manual', val, 'kg', co2e_kg, {
      sub_category: process_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'manufacturing', process_type, quantity_kg: val, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/purchased-goods — Scope 3
router.post('/purchased-goods', verifyToken, async (req, res) => {
  try {
    const { material_type, quantity_kg, facility_id, notes } = req.body;
    if (!material_type || !quantity_kg) return res.status(400).json({ error: 'material_type and quantity_kg required' });
    const val = parseFloat(quantity_kg);
    const co2e_kg = await calculateCO2e('purchased_goods', material_type, val, db);
    const fi = await getFactorInfo('purchased_goods', material_type);
    const id = await insertRecord(req.user.id, 'purchased_goods', 'manual', val, 'kg', co2e_kg, {
      sub_category: material_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'purchased_goods', material_type, quantity_kg: val, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/emissions/renewable — Renewable electricity (Scope 2 market-based)
router.post('/renewable', verifyToken, async (req, res) => {
  try {
    const { source_type, kwh, facility_id, notes } = req.body;
    if (!source_type || !kwh) return res.status(400).json({ error: 'source_type and kwh required' });
    const val = parseFloat(kwh);
    const co2e_kg = await calculateCO2e('renewable_electricity', source_type, val, db);
    const fi = await getFactorInfo('renewable_electricity', source_type);
    const id = await insertRecord(req.user.id, 'renewable_electricity', 'manual', val, 'kWh', co2e_kg, {
      sub_category: source_type,
      facility_id,
      emission_factor_id: fi?.id,
      scope: fi?.scope,
      notes,
    });
    res.status(201).json({ id, category: 'renewable_electricity', source_type, kwh: val, co2e_kg, scope: fi?.scope });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/emissions/:id — Edit record with audit trail
router.put('/:id', verifyToken, async (req, res) => {
  try {
    const recordId = db.normalizeId(req.params.id);
    const uid = db.normalizeId(req.user.id);
    const record = await db.getById('emission_records', recordId);
    if (!record || db.normalizeId(record.user_id) !== uid) {
      return res.status(404).json({ error: 'Record not found' });
    }

    const { value, unit, notes, facility_id, sub_category } = req.body;
    const oldValues = {
      value: record.value,
      unit: record.unit,
      notes: record.notes ?? null,
      facility_id: record.facility_id ?? null,
      sub_category: record.sub_category ?? null,
      co2e_kg: record.co2e_kg,
    };

    let newCo2e = record.co2e_kg;
    const newSubCat = sub_category || record.sub_category;
    const newValue = value !== undefined ? parseFloat(value) : record.value;
    if ((value !== undefined && newValue !== record.value) || (sub_category && sub_category !== record.sub_category)) {
      try {
        newCo2e = await calculateCO2e(record.category, newSubCat || record.category, newValue, db);
      } catch (_) {}
    }

    const now = nowIso();
    const newValues = {
      value: newValue,
      unit: unit || record.unit,
      notes: notes !== undefined ? notes : (record.notes ?? null),
      facility_id: facility_id !== undefined ? db.normalizeId(facility_id) : (record.facility_id ?? null),
      sub_category: newSubCat ?? null,
      co2e_kg: newCo2e,
    };

    await db.update('emission_records', recordId, { ...newValues, updated_at: now });
    await db.insert('emission_audit_log', {
      record_id: record.id,
      user_id: uid,
      action: 'update',
      old_values: JSON.stringify(oldValues),
      new_values: JSON.stringify(newValues),
      created_at: now,
    });

    res.json({ id: record.id, ...newValues, category: record.category });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/emissions — Enhanced with filters & pagination
router.get('/', verifyToken, async (req, res) => {
  try {
    const { period = 'month', category, scope, facility_id, source, start_date, end_date, page = 1, limit = 50 } = req.query;
    const lim = Math.min(parseInt(limit, 10) || 50, 200);
    const pg = Math.max(parseInt(page, 10) || 1, 1);
    const offset = (pg - 1) * lim;
    const uid = db.normalizeId(req.user.id);

    const allUserRecords = await db.findMany('emission_records', 'user_id', uid);

    let startBound;
    let endBound = null;
    if (start_date && end_date) {
      startBound = start_date;
      endBound = end_date;
    } else {
      switch (period) {
        case 'today': startBound = daysAgoDateStr(0); break;
        case 'week': startBound = daysAgoDateStr(7); break;
        case 'year': startBound = daysAgoDateStr(365); break;
        default: startBound = daysAgoDateStr(30);
      }
    }

    const facId = facility_id ? db.normalizeId(facility_id) : null;
    const filtered = allUserRecords
      .filter((r) => {
        if (endBound) {
          if (!isDateBetween(r.recorded_at, startBound, endBound)) return false;
        } else {
          if (!isDateOnOrAfter(r.recorded_at, startBound)) return false;
        }
        if (category && r.category !== category) return false;
        if (scope && r.scope !== scope) return false;
        if (facId !== null && db.normalizeId(r.facility_id) !== facId) return false;
        if (source && r.source !== source) return false;
        return true;
      })
      .sort((a, b) => String(b.recorded_at).localeCompare(String(a.recorded_at)));

    const total = filtered.length;
    const records = filtered.slice(offset, offset + lim);
    res.json({ records, total, page: pg, limit: lim, has_more: offset + records.length < total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch emissions' });
  }
});

// GET /api/emissions/warnings — Missing data warnings
router.get('/warnings', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const allUserRecords = await db.findMany('emission_records', 'user_id', uid);
    const categories = ['electricity', 'transport', 'waste', 'water'];
    const warnings = [];
    for (const cat of categories) {
      const catRecords = allUserRecords
        .filter((r) => r.category === cat)
        .sort((a, b) => String(b.recorded_at).localeCompare(String(a.recorded_at)));
      const last = catRecords[0]?.recorded_at || null;
      const isOld = !last || (Date.now() - new Date(last).getTime()) > 30 * 86400000;
      if (isOld) {
        warnings.push({
          category: cat,
          last_recorded: last,
          days_since: last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null,
          message: `No ${cat} data recorded in the last 30 days`,
        });
      }
    }
    res.json(warnings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to check warnings' });
  }
});

// GET /api/emissions/duplicates — Duplicate detection
router.get('/duplicates', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const cutoff = daysAgoDateStr(30);
    const recent = (await db.findMany('emission_records', 'user_id', uid))
      .filter((r) => isDateOnOrAfter(r.recorded_at, cutoff));

    const groups = new Map();
    for (const r of recent) {
      const day = toDateStr(r.recorded_at);
      const key = `${r.category}::${r.value}::${r.unit}::${day}`;
      const curr = groups.get(key) || { category: r.category, value: r.value, unit: r.unit, day, count: 0 };
      curr.count += 1;
      groups.set(key, curr);
    }

    const dupes = Array.from(groups.values())
      .filter((g) => g.count > 1)
      .sort((a, b) => b.day.localeCompare(a.day));
    res.json(dupes);
  } catch (err) {
    res.status(500).json({ error: 'Failed to check duplicates' });
  }
});

// GET /api/emissions/:id/history — Audit history
router.get('/:id/history', verifyToken, async (req, res) => {
  try {
    const recordId = db.normalizeId(req.params.id);
    const uid = db.normalizeId(req.user.id);
    const record = await db.getById('emission_records', recordId);
    if (!record || db.normalizeId(record.user_id) !== uid) {
      return res.status(404).json({ error: 'Record not found' });
    }
    const history = (await db.findMany('emission_audit_log', 'record_id', record.id))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

    res.json(
      history.map((h) => ({
        ...h,
        old_values: h.old_values ? JSON.parse(h.old_values) : null,
        new_values: h.new_values ? JSON.parse(h.new_values) : null,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

module.exports = router;
