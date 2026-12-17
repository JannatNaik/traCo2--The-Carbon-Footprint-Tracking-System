const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Rule-based Recommendations Engine (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    // Login with dummy user
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dummy.user@traco2.local', password: 'DummyUser@2026' })
    });
    const data = await loginRes.json();
    userToken = data.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/recommendations should return actionable suggestions and estimated savings', async () => {
    const res = await fetch(`${baseUrl}/api/recommendations?period_days=30`, {
      headers: { Authorization: `Bearer ${userToken}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.category, 'Should identify top emission category');
    assert.ok(body.suggestion, 'Should provide actionable recommendation text');
    assert.ok(typeof body.current_co2e === 'number');
    assert.ok(typeof body.estimated_saving_kg === 'number');
    assert.ok(body.period_days === 30);
  });
});
