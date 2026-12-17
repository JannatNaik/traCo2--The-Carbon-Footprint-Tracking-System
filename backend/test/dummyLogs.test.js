const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const app = require('../src/app');
const { toDateStr } = require('../src/lib/dateUtils');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Dummy User & 10 Days Emission Logs (TDD)', () => {
  let server;
  let baseUrl;
  const DUMMY_EMAIL = 'dummy.user@traco2.local';
  const DUMMY_PASSWORD = 'DummyUser@2026';

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('Dummy user should exist in database with correct credentials and profile', async () => {
    const user = await db.findOne('users', 'email', DUMMY_EMAIL);
    assert.ok(user, `User with email ${DUMMY_EMAIL} should exist in database`);
    assert.strictEqual(user.email, DUMMY_EMAIL);
    assert.strictEqual(user.is_active, 1);

    const validPassword = bcrypt.compareSync(DUMMY_PASSWORD, user.password_hash);
    assert.ok(validPassword, 'Dummy user password should match DummyUser@2026');

    const profile = await db.getByKey('user_profile', user.id);
    assert.ok(profile, 'Profile should exist for dummy user');
    assert.ok(profile.vehicle_type, 'Profile should have vehicle_type');
    assert.ok(profile.fuel_type, 'Profile should have fuel_type');
  });

  test('Dummy user should have emission logs spanning at least 10 distinct days', async () => {
    const user = await db.findOne('users', 'email', DUMMY_EMAIL);
    assert.ok(user, 'User must exist to check emission logs');

    const records = await db.findMany('emission_records', 'user_id', user.id);
    const distinctDays = new Set(records.map((r) => toDateStr(r.recorded_at)).filter(Boolean));

    assert.ok(
      distinctDays.size >= 10,
      `Expected at least 10 distinct days of data logs, but found ${distinctDays.size}`
    );

    const totalCo2e = records.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
    assert.ok(records.length >= 10, 'Expected at least 10 emission entries');
    assert.ok(totalCo2e > 0, 'Total CO2e should be positive');

    const categories = new Set(records.map((r) => r.category));
    for (const expectedCat of ['electricity', 'transport', 'food', 'waste', 'water']) {
      assert.ok(
        categories.has(expectedCat),
        `Expected dummy user logs to include category '${expectedCat}', found: ${Array.from(categories).join(', ')}`
      );
    }
  });

  test('POST /api/auth/login should authenticate dummy user and return access token', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: DUMMY_EMAIL, password: DUMMY_PASSWORD }),
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.accessToken, 'Login should return accessToken');
    assert.strictEqual(body.user.email, DUMMY_EMAIL);
  });

  test('GET /api/dashboard should return populated 10-day trends, breakdown, and score for dummy user', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: DUMMY_EMAIL, password: DUMMY_PASSWORD }),
    });
    const { accessToken } = await loginRes.json();

    const dashRes = await fetch(`${baseUrl}/api/dashboard?period=month`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    assert.strictEqual(dashRes.status, 200);
    const dash = await dashRes.json();

    assert.ok(dash.total_co2e > 0, 'Dashboard total_co2e should be greater than 0');
    assert.ok(typeof dash.sustainability_score === 'number', 'sustainability_score should be a number');
    assert.ok(dash.sustainability_score >= 0 && dash.sustainability_score <= 100, 'score should be between 0 and 100');

    assert.ok(dash.by_category.electricity.co2e_kg > 0, 'Electricity breakdown should be > 0');
    assert.ok(dash.by_category.transport.co2e_kg > 0, 'Transport breakdown should be > 0');
    assert.ok(dash.by_category.food.co2e_kg > 0, 'Food breakdown should be > 0');
    assert.ok(dash.by_category.waste.co2e_kg > 0, 'Waste breakdown should be > 0');
    assert.ok(dash.by_category.water.co2e_kg > 0, 'Water breakdown should be > 0');

    assert.strictEqual(dash.trend.length, 30, 'Month trend should have 30 daily points');
    const daysWithData = dash.trend.filter((t) => t.co2e > 0);
    assert.ok(daysWithData.length >= 7, `Expected multiple trend points with co2e > 0, found ${daysWithData.length}`);

    assert.ok(Array.isArray(dash.recent_activity) && dash.recent_activity.length > 0, 'Recent activity should exist');
  });

  test('GET /api/reports and CSV export should work with dummy user 10-day logs', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: DUMMY_EMAIL, password: DUMMY_PASSWORD }),
    });
    const { accessToken } = await loginRes.json();

    const repRes = await fetch(`${baseUrl}/api/reports?period=monthly`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.strictEqual(repRes.status, 200);
    const rep = await repRes.json();
    assert.ok(rep.records.length >= 10, 'Report should contain at least 10 records');
    assert.ok(rep.total_co2e > 0, 'Report total CO2e should be positive');

    const csvRes = await fetch(`${baseUrl}/api/reports/export/csv?period=monthly`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.strictEqual(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('date,category,source,value,unit,co2e_kg,scope,notes'));
    assert.ok(csvText.split('\n').length > 10, 'CSV should have header plus multiple records');
  });
});
