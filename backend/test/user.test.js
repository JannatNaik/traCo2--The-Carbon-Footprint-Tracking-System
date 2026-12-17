const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');

describe('Module: User Profile Management (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  const uniqueEmail = `user.profile.${Date.now()}@traco2.local`;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Profile Tester', email: uniqueEmail })),
    });
    assert.strictEqual(regRes.status, 201);
    const data = await regRes.json();
    userToken = data.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/user/profile should require authentication', async () => {
    const res = await fetch(`${baseUrl}/api/user/profile`);
    assert.strictEqual(res.status, 401);
  });

  test('GET /api/user/profile should return user details and empty profile initially', async () => {
    const res = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.email, uniqueEmail);
    assert.ok(body.profile, 'Profile object should exist');
  });

  test('PUT /api/user/profile should update profile fields and return updated data', async () => {
    const updates = {
      name: 'Profile Tester Updated',
      vehicle_type: 'Bike',
      fuel_type: 'electric',
      vehicle_mileage_kmpl: 45.0,
      electricity_meter_type: 'smart',
      kwh_per_unit: 1.0,
      diet_type: 'vegan',
      location: 'Pune, India',
    };

    const res = await fetch(`${baseUrl}/api/user/profile`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates),
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.name, 'Profile Tester Updated');
    assert.strictEqual(body.profile.vehicle_type, 'Bike');
    assert.strictEqual(body.profile.fuel_type, 'electric');
    assert.strictEqual(body.profile.diet_type, 'vegan');
    assert.strictEqual(body.profile.location, 'Pune, India');
  });
});
