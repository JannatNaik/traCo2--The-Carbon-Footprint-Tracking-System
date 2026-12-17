const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');

describe('Module: Device Management & Telemetry Endpoint (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let otherUserToken;
  let deviceId;
  const testDeviceCode = `ESP32-${Date.now().toString().slice(-6)}`;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const reg1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Device Owner' })),
    });
    userToken = (await reg1.json()).accessToken;

    const reg2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Other User' })),
    });
    otherUserToken = (await reg2.json()).accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('POST /api/device/register should register a new ESP32 device', async () => {
    const res = await fetch(`${baseUrl}/api/device/register`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ device_code: testDeviceCode, type: 'electricity' }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.ok(body.id);
    assert.strictEqual(body.device_code, testDeviceCode);
    assert.strictEqual(body.type, 'electricity');
    assert.strictEqual(body.status, 'pending');
    deviceId = body.id;
  });

  test('POST /api/device/register should reject duplicate device code', async () => {
    const res = await fetch(`${baseUrl}/api/device/register`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ device_code: testDeviceCode, type: 'electricity' }),
    });

    assert.strictEqual(res.status, 409);
    const body = await res.json();
    assert.strictEqual(body.error, 'Device code already registered');
  });

  test('GET /api/device should list registered devices for user', async () => {
    const res = await fetch(`${baseUrl}/api/device`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body));
    const found = body.find((d) => d.device_code === testDeviceCode);
    assert.ok(found, 'Registered device should appear in list');
  });

  test('POST /api/device/data enforces authentication & device ownership and converts telemetry to CO2e', async () => {
    // 1. Unauthenticated rejected
    const unauth = await fetch(`${baseUrl}/api/device/data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: testDeviceCode, reading_type: 'kwh', value: 10, unit: 'kWh' }),
    });
    assert.strictEqual(unauth.status, 401);

    // 2. Non-owner rejected
    const nonOwner = await fetch(`${baseUrl}/api/device/data`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherUserToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: testDeviceCode, reading_type: 'kwh', value: 10, unit: 'kWh' }),
    });
    assert.strictEqual(nonOwner.status, 403);

    // 3. Owner succeeds and converts 10 kWh * 0.82 = 8.2 kg CO2e
    const okRes = await fetch(`${baseUrl}/api/device/data`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_code: testDeviceCode, reading_type: 'kwh', value: 10, unit: 'kWh' }),
    });
    assert.strictEqual(okRes.status, 201);
    const body = await okRes.json();
    assert.strictEqual(body.converted, true);
    assert.strictEqual(body.co2e_kg, 8.2);
    assert.ok(body.emission_record_id);
  });

  test('DELETE /api/device/:id should unlink device from user', async () => {
    const res = await fetch(`${baseUrl}/api/device/${deviceId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.message, 'Device unlinked');
  });
});
