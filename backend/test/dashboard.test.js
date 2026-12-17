const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDateRange, prevPeriod } = require('../src/routes/dashboard');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Dashboard Analytics & Sustainability Score (TDD)', () => {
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
    const data = await loginRes.json();
    userToken = data.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/dashboard?period=today should return today specific metrics', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard?period=today`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'today');
    assert.strictEqual(body.trend.length, 1);
    assert.ok(typeof body.total_co2e === 'number');
    assert.ok(body.by_category);
    assert.ok(Array.isArray(body.trend));
  });

  test('GET /api/dashboard?period=week should return exact 7-day trend array ending today', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard?period=week`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'week');
    assert.strictEqual(body.trend.length, 7);
    assert.strictEqual(body.trend[6].date, body.date_range.end);
  });

  test('GET /api/dashboard?period=month should return exact 30-day trend and calculated sustainability score', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard?period=month`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'month');
    assert.strictEqual(body.trend.length, 30);
    assert.strictEqual(body.trend[29].date, body.date_range.end);
    assert.ok(body.sustainability_score >= 0 && body.sustainability_score <= 100);
    assert.ok(Array.isArray(body.recent_activity));
  });

  test('GET /api/dashboard?period=year should return year aggregates', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard?period=year`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'year');
    assert.ok(body.total_co2e > 0);
  });

  test('Custom date ranges validate incomplete, invalid, and inverted bounds with 400', async () => {
    const missingEnd = await fetch(`${baseUrl}/api/dashboard?period=custom&start_date=2026-12-01`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(missingEnd.status, 400);

    const badLeap = await fetch(`${baseUrl}/api/dashboard?start_date=2025-02-29&end_date=2025-03-05`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(badLeap.status, 400);

    const inverted = await fetch(`${baseUrl}/api/dashboard?start_date=2026-12-10&end_date=2026-12-01`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(inverted.status, 400);

    const validCustom = await fetch(`${baseUrl}/api/dashboard?start_date=2024-02-28&end_date=2024-03-01`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(validCustom.status, 200);
    const body = await validCustom.json();
    // 2024 is leap year: Feb 28, Feb 29, Mar 01 => 3 points
    assert.strictEqual(body.trend.length, 3);
  });

  test('Unit: getDateRange handles leap-year Feb-to-Mar boundary and month transitions', () => {
    const leapRef = new Date('2024-03-03T12:00:00.000Z');
    const weekLeap = getDateRange('week', undefined, undefined, leapRef);
    assert.strictEqual(weekLeap.start, '2024-02-26');
    assert.strictEqual(weekLeap.end, '2024-03-03');

    const nonLeapRef = new Date('2025-03-03T12:00:00.000Z');
    const weekNonLeap = getDateRange('week', undefined, undefined, nonLeapRef);
    assert.strictEqual(weekNonLeap.start, '2025-02-25');
    assert.strictEqual(weekNonLeap.end, '2025-03-03');

    const prev = prevPeriod('2024-03-01', '2024-03-07');
    assert.strictEqual(prev.start, '2024-02-23');
    assert.strictEqual(prev.end, '2024-02-29');
  });
});
