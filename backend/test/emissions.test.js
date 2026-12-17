const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');

describe('Module: Emissions Tracking & Calculation Engine (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Emission Tester' })),
    });
    const data = await regRes.json();
    assert.strictEqual(regRes.status, 201);
    userToken = data.accessToken;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('POST /api/emissions/electricity should compute CO2e using DB factor and record entry', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ units: 100, energy_source: 'grid', period_days: 30 }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'electricity');
    assert.strictEqual(body.units, 100);
    assert.strictEqual(body.co2e_kg, 82.0);
  });

  test('POST /api/emissions/electricity (hydroelectric) should use IPCC lifecycle factor 0.024 kg CO2e/kWh', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ units: 500, energy_source: 'hydroelectric', period_days: 30 }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'electricity');
    assert.strictEqual(body.co2e_kg, 12.0);
  });

  test('POST /api/emissions/electricity (wind) should use IPCC lifecycle factor 0.011 kg CO2e/kWh', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ units: 1000, energy_source: 'wind', period_days: 30 }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'electricity');
    assert.strictEqual(body.co2e_kg, 11.0);
  });

  test('POST /api/emissions/transport should calculate CO2e = (distance / mileage) * fuel_factor', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/transport`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        vehicle_type: 'Car',
        fuel_type: 'petrol',
        distance_km: 150,
        mileage_kmpl: 15,
      }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'transport');
    assert.strictEqual(body.co2e_kg, 23.1);
  });

  test('POST /api/emissions/food should calculate CO2e based on diet_type factor * days', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/food`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ diet_type: 'vegan', days: 7 }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'food');
    assert.strictEqual(body.co2e_kg, 14.0);
  });

  test('POST /api/emissions/waste should calculate CO2e based on waste_type factor * quantity_kg', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/waste`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ waste_type: 'general', quantity_kg: 10 }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'waste');
    assert.strictEqual(body.co2e_kg, 25.0);
  });

  test('POST /api/emissions/water should calculate CO2e based on water consumption in liters', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/water`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ liters: 10000, water_type: 'tap' }),
    });

    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.category, 'water');
    assert.strictEqual(body.co2e_kg, 3.44);
  });

  test('POST /api/emissions/* should validate required fields and reject bad requests with 400', async () => {
    const res = await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    assert.strictEqual(res.status, 400);
  });

  test('GET /api/emissions should return logged records filtered by period and category', async () => {
    const res = await fetch(`${baseUrl}/api/emissions?period=month&category=electricity`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.records));
    assert.ok(body.records.length >= 1);
    assert.ok(body.records.every((r) => r.category === 'electricity'));
  });
});
