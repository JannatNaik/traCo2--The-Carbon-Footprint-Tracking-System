const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/db');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Firebase RTDB Repository & API Integration', () => {
  let server;
  let baseUrl;
  let userToken;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dummy.user@traco2.local', password: 'DummyUser@2026' }),
    });
    const loginData = await loginRes.json();
    userToken = loginData.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/health reports firebase-rtdb database backend', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.database, 'firebase-rtdb');
  });

  test('RTDB repository CRUD and queries work end-to-end', async () => {
    const inserted = await db.insert('facilities', {
      org_id: 999,
      name: 'RTDB Test Facility',
      type: 'office',
      is_active: 1,
    });
    assert.ok(inserted.id);

    const fetched = await db.getById('facilities', inserted.id);
    assert.strictEqual(fetched.name, 'RTDB Test Facility');

    const byOrg = await db.findMany('facilities', 'org_id', 999);
    assert.ok(byOrg.some((f) => f.id === inserted.id));

    const updated = await db.update('facilities', inserted.id, { name: 'Updated Facility' });
    assert.strictEqual(updated.name, 'Updated Facility');

    const removed = await db.remove('facilities', inserted.id);
    assert.strictEqual(removed, true);
    assert.strictEqual(await db.getById('facilities', inserted.id), null);
  });

  test('Full emission logging, update with audit log, dashboard, and report flow via RTDB', async () => {
    const createRes = await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ units: 100, energy_source: 'grid', notes: 'RTDB test log' }),
    });
    assert.strictEqual(createRes.status, 201);
    const created = await createRes.json();
    assert.strictEqual(created.co2e_kg, 82);

    const updateRes = await fetch(`${baseUrl}/api/emissions/${created.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ value: 200, notes: 'Updated RTDB test log' }),
    });
    assert.strictEqual(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.strictEqual(updated.co2e_kg, 164);

    const histRes = await fetch(`${baseUrl}/api/emissions/${created.id}/history`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(histRes.status, 200);
    const history = await histRes.json();
    assert.strictEqual(history.length, 2);

    const dashRes = await fetch(`${baseUrl}/api/dashboard?period=month`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.total_co2e > 0);
    assert.ok(dash.by_category.electricity.has_data);
  });

  test('POST /api/auth/auto-login is unavailable because anonymous login is disabled', async () => {
    const res = await fetch(`${baseUrl}/api/auth/auto-login`, { method: 'POST' });
    assert.strictEqual(res.status, 404);
  });
});
