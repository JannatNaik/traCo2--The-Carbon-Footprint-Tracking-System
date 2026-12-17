const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/db');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');
const { setEmailTransportForTest } = require('../src/lib/emailSender');
const { resetRateLimitStore } = require('../src/middleware/rateLimit');

describe('Module: Authentication & Authorization (TDD)', () => {
  let server;
  let baseUrl;
  const testUser = buildRegistrationPayload({
    fullName: 'Auth Test User',
    email: `auth.test.${Date.now()}@traco2.local`,
    password: 'SecurePassword@123',
  });

  before(async () => {
    resetRateLimitStore();
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    setEmailTransportForTest(null);
    resetRateLimitStore();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('POST /api/auth/register should create a new user with multi-step contract and return tokens', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.ok(body.accessToken, 'Should return accessToken');
    assert.strictEqual(body.user.email, testUser.email);
    assert.strictEqual(body.user.name, testUser.fullName);

    const setCookie = res.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('refreshToken='), 'Should set refreshToken httpOnly cookie');
  });

  test('POST /api/auth/register should reject duplicate email', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser),
    });

    assert.strictEqual(res.status, 409);
    const body = await res.json();
    assert.strictEqual(body.error, 'Email already registered');
  });

  test('POST /api/auth/register should reject short password (< 8 chars)', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ password: 'short' })),
    });

    assert.strictEqual(res.status, 400);
  });

  test('POST /api/auth/login should authenticate with valid credentials', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email, password: testUser.password }),
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.accessToken);
    assert.strictEqual(body.user.email, testUser.email);
  });

  test('POST /api/auth/login should reject invalid credentials', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email, password: 'WrongPassword' }),
    });

    assert.strictEqual(res.status, 401);
    const body = await res.json();
    assert.strictEqual(body.error, 'Invalid credentials');
  });

  test('POST /api/auth/forgot-password never returns reset_token, sends email, invalidates refresh sessions, and enforces rate limit', async () => {
    // Capture login refresh cookie before password reset
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email, password: testUser.password }),
    });
    const oldCookie = loginRes.headers.get('set-cookie').split(';')[0];

    let capturedResetUrl = null;
    setEmailTransportForTest(async ({ resetUrl }) => {
      capturedResetUrl = resetUrl;
    });

    const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email }),
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.reset_token, undefined, 'Reset token must NEVER be returned in API response');
    assert.ok(!JSON.stringify(body).includes('reset_token'));
    assert.ok(capturedResetUrl && capturedResetUrl.includes('token='), 'Email provider should receive reset URL');

    // Non-existent email returns identical generic response
    const unknownRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@traco2.local' }),
    });
    assert.strictEqual(unknownRes.status, 200);
    const unknownBody = await unknownRes.json();
    assert.strictEqual(unknownBody.message, body.message);
    assert.strictEqual(unknownBody.reset_token, undefined);

    const token = new URL(capturedResetUrl).searchParams.get('token');
    const newPassword = 'NewSecretPassword@999';
    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    assert.strictEqual(resetRes.status, 200);

    // One-time use check: reusing same token fails
    const reuseRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: 'AnotherPassword@999' }),
    });
    assert.strictEqual(reuseRes.status, 400);

    // Old refresh cookie must be invalidated after password reset
    const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: oldCookie },
    });
    assert.strictEqual(refreshRes.status, 401);

    // Verify user can log in with the new password
    const loginNewRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email, password: newPassword }),
    });
    assert.strictEqual(loginNewRes.status, 200);

    // Rate limiting check (max 5 requests per window; 2 already used above)
    for (let i = 0; i < 3; i++) {
      await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testUser.email }),
      });
    }
    const rateLimitedRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email }),
    });
    assert.strictEqual(rateLimitedRes.status, 429);
  });

  test('POST /api/admin/auth/login should authenticate admin with scope: admin', async () => {
    const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@traco2.local', password: 'Admin@1234' }),
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.accessToken);
    assert.strictEqual(body.admin.email, 'admin@traco2.local');
  });

  test('Role isolation: Admin token should be rejected on user routes', async () => {
    const adminLoginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@traco2.local', password: 'Admin@1234' }),
    });
    const { accessToken: adminToken } = await adminLoginRes.json();

    const userRouteRes = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(userRouteRes.status, 403, 'Admin token should not access user-scoped routes');
  });

  test('Role isolation: User token should be rejected on admin routes', async () => {
    const userLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'dummy.user@traco2.local', password: 'DummyUser@2026' }),
    });
    const { accessToken: userToken } = await userLoginRes.json();

    const adminRouteRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(adminRouteRes.status, 403, 'User token should not access admin-scoped routes');
  });
});
