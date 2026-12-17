const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { calculateCO2e } = require('../lib/co2Calculator');
const { nowIso } = require('../lib/dateUtils');

const router = express.Router();

// POST /api/device/register
router.post('/register', verifyToken, async (req, res) => {
  try {
    const { device_code, type } = req.body;
    if (!device_code || !type) return res.status(400).json({ error: 'device_code and type required' });
    if (!['electricity', 'gps'].includes(type)) return res.status(400).json({ error: 'type must be electricity or gps' });

    const code = device_code.toUpperCase();
    const existing = await db.findOne('devices', 'device_code', code);
    if (existing) return res.status(409).json({ error: 'Device code already registered' });

    const created = await db.insert('devices', {
      user_id: db.normalizeId(req.user.id),
      device_code: code,
      type,
      status: 'pending',
      last_seen_at: null,
      created_at: nowIso(),
    });

    res.status(201).json({ id: created.id, device_code: code, type, status: 'pending' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// GET /api/device
router.get('/', verifyToken, async (req, res) => {
  try {
    const devices = (await db.findMany('devices', 'user_id', db.normalizeId(req.user.id)))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .map((d) => ({
        id: d.id,
        device_code: d.device_code,
        type: d.type,
        status: d.status,
        last_seen_at: d.last_seen_at || null,
        created_at: d.created_at,
      }));
    res.json(devices);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch devices' });
  }
});

// DELETE /api/device/:id
router.delete('/:id', verifyToken, async (req, res) => {
  try {
    const deviceId = db.normalizeId(req.params.id);
    const uid = db.normalizeId(req.user.id);
    const device = await db.getById('devices', deviceId);
    if (!device || db.normalizeId(device.user_id) !== uid) {
      return res.status(404).json({ error: 'Device not found' });
    }
    await db.remove('devices', deviceId);
    res.json({ message: 'Device unlinked' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to unlink device' });
  }
});

// POST /api/device/data — Ingest IoT readings and convert to emission records
router.post('/data', verifyToken, async (req, res) => {
  try {
    const { device_code, reading_type, value, unit, timestamp } = req.body;
    if (!device_code || !reading_type || value === undefined || !unit) {
      return res.status(400).json({ error: 'device_code, reading_type, value and unit required' });
    }

    const uid = db.normalizeId(req.user.id);
    const device = await db.findOne('devices', 'device_code', device_code.toUpperCase());
    if (!device) return res.status(404).json({ error: 'Device not found' });
    if (db.normalizeId(device.user_id) !== uid) return res.status(403).json({ error: 'Device not owned by this user' });

    const now = nowIso();
    const numericVal = parseFloat(value);

    const reading = await db.insert('iot_readings', {
      device_id: device.id,
      user_id: uid,
      reading_type,
      value: numericVal,
      unit,
      processed: 0,
      emission_record_id: null,
      received_at: now,
      created_at: now,
    });

    let co2e_kg = null;
    let category = null;
    let subCategory = null;
    let scope = null;
    let factorInfo = null;

    try {
      if (device.type === 'electricity' && reading_type === 'kwh') {
        const factors = await db.findMany('carbon_factors', 'category', 'electricity');
        factorInfo = factors.find((f) => f.fuel_or_source_type === 'grid');
        if (factorInfo) {
          co2e_kg = await calculateCO2e('electricity', 'grid', numericVal, db);
          category = 'electricity';
          subCategory = 'grid';
          scope = factorInfo.scope;
        }
      } else if (device.type === 'gps' && reading_type === 'km') {
        const factors = await db.findMany('carbon_factors', 'category', 'vehicle');
        factorInfo = factors.find((f) => f.fuel_or_source_type === 'petrol_fleet');
        if (factorInfo) {
          co2e_kg = await calculateCO2e('vehicle', 'petrol_fleet', numericVal, db);
          category = 'vehicle';
          subCategory = 'petrol_fleet';
          scope = factorInfo.scope;
        }
      }
    } catch (_) {
      // Factor not found — reading stored but not converted
    }

    let recordId = null;
    if (co2e_kg !== null && factorInfo) {
      const rec = await db.insert('emission_records', {
        user_id: uid,
        category,
        source: 'iot',
        value: numericVal,
        unit,
        co2e_kg,
        sub_category: subCategory || null,
        scope: scope || null,
        emission_factor_id: factorInfo.id,
        recorded_at: timestamp || now,
        updated_at: now,
      });
      recordId = rec.id;

      await db.update('iot_readings', reading.id, { processed: 1, emission_record_id: recordId });
    }

    await db.update('devices', device.id, { status: 'active', last_seen_at: now });

    res.status(201).json({
      message: 'IoT reading ingested',
      reading_id: reading.id,
      category,
      value: numericVal,
      unit,
      co2e_kg: co2e_kg !== null ? parseFloat(co2e_kg.toFixed(4)) : null,
      scope,
      emission_record_id: recordId,
      converted: co2e_kg !== null,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to ingest IoT data' });
  }
});

// GET /api/device/readings — List raw IoT readings
router.get('/readings', verifyToken, async (req, res) => {
  try {
    const { processed } = req.query;
    const uid = db.normalizeId(req.user.id);
    const [rawReadings, devices] = await Promise.all([
      db.findMany('iot_readings', 'user_id', uid),
      db.findMany('devices', 'user_id', uid),
    ]);

    const deviceMap = new Map(devices.map((d) => [db.normalizeId(d.id), d]));
    let readings = rawReadings.map((ir) => {
      const d = deviceMap.get(db.normalizeId(ir.device_id));
      return {
        id: ir.id,
        device_id: ir.device_id,
        device_code: d?.device_code || null,
        device_type: d?.type || null,
        reading_type: ir.reading_type,
        value: ir.value,
        unit: ir.unit,
        processed: ir.processed,
        emission_record_id: ir.emission_record_id || null,
        received_at: ir.received_at,
      };
    });

    if (processed !== undefined) {
      const target = processed === 'true' ? 1 : 0;
      readings = readings.filter((r) => r.processed === target);
    }

    readings.sort((a, b) => String(b.received_at || '').localeCompare(String(a.received_at || '')));
    res.json({ readings });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch IoT readings' });
  }
});

module.exports = router;
