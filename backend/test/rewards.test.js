const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/db');
const { checkAndAwardBadges } = require('../src/lib/badgeChecker');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Gamification, Badges & Challenges (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let testUserId;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dummy.user@traco2.local', password: 'DummyUser@2026' }),
    });
    const data = await loginRes.json();
    userToken = data.accessToken;
    testUserId = data.user.id;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/rewards/badges should list all badges with user earned status', async () => {
    const res = await fetch(`${baseUrl}/api/rewards/badges`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body));
    assert.ok(body.length >= 5);
    const starterBadge = body.find((b) => b.criteria_type === 'records_count');
    assert.ok(starterBadge);
    assert.strictEqual(starterBadge.earned, true);
    assert.ok(starterBadge.earned_at);
  });

  test('GET /api/rewards/credits should return carbon credits balance', async () => {
    const res = await fetch(`${baseUrl}/api/rewards/credits`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(typeof body.credits === 'number');
  });

  test('GET /api/rewards/challenges should calculate progress from emissions automatically', async () => {
    const res = await fetch(`${baseUrl}/api/rewards/challenges`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body));
    for (const challenge of body) {
      assert.ok(challenge.title);
      assert.ok(typeof challenge.user_progress === 'number');
      assert.ok(typeof challenge.completed === 'boolean');
    }
  });

  test('Unit: checkAndAwardBadges should evaluate criteria correctly and award badges', async () => {
    await checkAndAwardBadges(testUserId, db);
    const earned = await db.findMany('user_badges', 'user_id', testUserId);
    assert.ok(earned.length > 0, 'User should have earned badges from records');
  });
});
