const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');

describe('Module: Reports & CSV Export (TDD)', () => {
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
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Report Tester' })),
    });
    userToken = (await regRes.json()).accessToken;

    await fetch(`${baseUrl}/api/emissions/electricity`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ units: 50, energy_source: 'grid', notes: '=CMD("calc")' }),
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('GET /api/reports?period=monthly should return category and source breakdown', async () => {
    const res = await fetch(`${baseUrl}/api/reports?period=monthly`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'monthly');
    assert.ok(body.start && body.end);
    assert.ok(body.total_co2e > 0);
    assert.ok(body.by_category);
    assert.ok(body.by_source);
    assert.ok(Array.isArray(body.records));
  });

  test('GET /api/reports?period=weekly should return weekly records', async () => {
    const res = await fetch(`${baseUrl}/api/reports?period=weekly`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.period, 'weekly');
  });

  test('GET /api/reports/export/csv should stream valid CSV data and neutralize formula injection', async () => {
    const res = await fetch(`${baseUrl}/api/reports/export/csv?period=monthly`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('text/csv'));
    assert.ok(res.headers.get('content-disposition').includes('attachment; filename='));

    const csvText = await res.text();
    const lines = csvText.trim().split('\n');
    assert.strictEqual(lines[0], 'date,category,source,value,unit,co2e_kg,scope,notes');
    assert.ok(lines.length > 1, 'CSV should contain data rows');
    assert.ok(csvText.includes('"\'=CMD(""calc"")"'), 'Formula-leading notes must be escaped with leading apostrophe');
  });
});
