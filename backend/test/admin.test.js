const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/db');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Admin Panel & Carbon Factor CRUD (TDD)', () => {
  let server;
  let baseUrl;
  let adminToken;
  let createdFactorId;
  let createdBadgeId;
  let createdChallengeId;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    // Login as Admin
    const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@traco2.local', password: 'Admin@1234' })
    });
    const data = await loginRes.json();
    adminToken = data.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/admin/dashboard should return system-wide totals and device statistics', async () => {
    const res = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.users.total >= 1);
    assert.ok(typeof body.emissions.total_co2e === 'number');
    assert.ok(typeof body.devices.total === 'number');
  });

  test('GET /api/admin/users and PATCH /api/admin/users/:id/status should manage user activation', async () => {
    const listRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(listRes.status, 200);
    const users = await listRes.json();
    assert.ok(Array.isArray(users));
    assert.ok(users.length >= 1);

    const targetUser = users[0];

    // Deactivate user
    const deactRes = await fetch(`${baseUrl}/api/admin/users/${targetUser.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ is_active: false })
    });
    assert.strictEqual(deactRes.status, 200);

    // Reactivate user
    const reactRes = await fetch(`${baseUrl}/api/admin/users/${targetUser.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ is_active: true })
    });
    assert.strictEqual(reactRes.status, 200);
  });

  test('GET /api/admin/devices should list all devices with assigned user info', async () => {
    const res = await fetch(`${baseUrl}/api/admin/devices`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body));
  });

  test('GET /api/admin/sensor-data should return paginated hardware telemetry records', async () => {
    const res = await fetch(`${baseUrl}/api/admin/sensor-data?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.page, 1);
    assert.ok(Array.isArray(body.records));
  });

  test('Carbon Factors CRUD: Admin can create, read, update, and delete carbon factors', async () => {
    // 1. CREATE new carbon factor
    const newFactor = {
      category: 'transport',
      fuel_or_source_type: `hydrogen_${Date.now()}`,
      factor_value: 0.12,
      unit: 'kg CO2e/km'
    };

    const createRes = await fetch(`${baseUrl}/api/admin/carbon-factors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(newFactor)
    });

    assert.strictEqual(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.id);
    assert.strictEqual(created.factor_value, 0.12);
    createdFactorId = created.id;

    // 2. READ list of carbon factors
    const listRes = await fetch(`${baseUrl}/api/admin/carbon-factors`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(listRes.status, 200);
    const factors = await listRes.json();
    assert.ok(factors.some(f => f.id === createdFactorId));

    // 3. UPDATE carbon factor value
    const updateRes = await fetch(`${baseUrl}/api/admin/carbon-factors/${createdFactorId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ factor_value: 0.15, unit: 'kg CO2e/km' })
    });
    assert.strictEqual(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.strictEqual(updated.factor_value, 0.15);

    // 4. DELETE carbon factor
    const delRes = await fetch(`${baseUrl}/api/admin/carbon-factors/${createdFactorId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(delRes.status, 200);
  });

  test('Rewards CRUD: Admin can manage badges and challenges', async () => {
    // 1. Create Badge
    const badgeRes = await fetch(`${baseUrl}/api/admin/rewards/badges`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'Solar Master',
        description: 'Generated 500 kWh of solar energy',
        icon: '☀️',
        criteria_type: 'electricity_monthly_max',
        criteria_value: 50
      })
    });
    assert.strictEqual(badgeRes.status, 201);
    const badge = await badgeRes.json();
    createdBadgeId = badge.id;

    // Delete Badge
    const delBadgeRes = await fetch(`${baseUrl}/api/admin/rewards/badges/${createdBadgeId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(delBadgeRes.status, 200);

    // 2. Create Challenge
    const chalRes = await fetch(`${baseUrl}/api/admin/rewards/challenges`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: 'Zero Waste Weekend',
        description: 'Keep waste under 2kg this weekend',
        start_date: '2026-09-18',
        end_date: '2026-09-20',
        reward_credits: 75,
        target_co2e_kg: 5.0
      })
    });
    assert.strictEqual(chalRes.status, 201);
    const challenge = await chalRes.json();
    createdChallengeId = challenge.id;

    // Delete Challenge
    const delChalRes = await fetch(`${baseUrl}/api/admin/rewards/challenges/${createdChallengeId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(delChalRes.status, 200);
  });
});
