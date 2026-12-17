const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const db = require('../src/db');
const { seedBaselineData } = require('../src/db/seedData');
const { hasPermission } = require('../src/lib/teamManagement');
const { daysAgoDateStr } = require('../src/lib/dateUtils');

describe('Modules 11-14: Team Management, Analytics Suite, Public Hub & Future Capabilities (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let testUserId;
  let orgId;
  let fac1Id;
  let fac2Id;

  before(async () => {
    await db.clearAllMock();
    await seedBaselineData(db);

    const hash = bcrypt.hashSync('TestPass@2026', 10);
    const user = await db.insert('users', {
      name: 'Owner User',
      email: 'owner@traco2.test',
      password_hash: hash,
      is_active: 1,
      registration_complete: 1,
      created_at: new Date().toISOString(),
    });
    testUserId = user.id;

    const org = await db.insert('organizations', {
      user_id: testUserId,
      name: 'Vertex CleanTech',
      industry_sector: 'CleanTech',
      country: 'India',
      created_at: new Date().toISOString(),
    });
    orgId = org.id;

    const f1 = await db.insert('facilities', { org_id: orgId, name: 'Plant A', type: 'Factory', is_active: 1 });
    const f2 = await db.insert('facilities', { org_id: orgId, name: 'Office B', type: 'Office', is_active: 1 });
    fac1Id = f1.id;
    fac2Id = f2.id;

    const d5 = `${daysAgoDateStr(5)}T10:00:00.000Z`;
    await db.insert('emission_records', { user_id: testUserId, facility_id: fac1Id, category: 'electricity', sub_category: 'solar', source: 'iot', value: 100, unit: 'kWh', co2e_kg: 5, scope: 'scope_2', recorded_at: d5 });
    await db.insert('emission_records', { user_id: testUserId, facility_id: fac2Id, category: 'transport', sub_category: 'petrol', source: 'manual', value: 40, unit: 'km', co2e_kg: 6.2, scope: 'scope_1', recorded_at: d5 });

    userToken = jwt.sign(
      { id: testUserId, email: 'owner@traco2.test', scope: 'user' },
      process.env.JWT_SECRET || 'dev_jwt_secret',
      { expiresIn: '1h' }
    );

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test('Module 11: 5 organization roles, facility-level permissions, invitations & acceptance', async () => {
    assert.strictEqual(hasPermission('viewer', 'write'), false);
    assert.strictEqual(hasPermission('viewer', 'read'), true);
    assert.strictEqual(hasPermission('facility_manager', 'write', fac1Id, [fac1Id]), true);
    assert.strictEqual(hasPermission('facility_manager', 'write', fac2Id, [fac1Id]), false);

    const rolesRes = await fetch(`${baseUrl}/api/team/roles`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(rolesRes.status, 200);
    const { roles } = await rolesRes.json();
    assert.strictEqual(roles.length, 5);

    const invRes = await fetch(`${baseUrl}/api/team/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        name: 'Facility Lead',
        email: 'fac@vertex.test',
        role: 'facility_manager',
        facility_ids: [fac1Id],
      }),
    });
    assert.strictEqual(invRes.status, 201);
    const { invitation } = await invRes.json();

    const accRes = await fetch(`${baseUrl}/api/team/invitations/${invitation.invite_token}/accept`, {
      method: 'POST',
    });
    assert.strictEqual(accRes.status, 200);
    const accBody = await accRes.json();
    assert.strictEqual(accBody.member.role, 'facility_manager');
    assert.deepStrictEqual(accBody.member.facility_ids, [fac1Id]);

    const patchRes = await fetch(`${baseUrl}/api/team/members/${accBody.member.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ role: 'sustainability_manager', facility_ids: [fac1Id, fac2Id] }),
    });
    assert.strictEqual(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.strictEqual(patched.member.role, 'sustainability_manager');
  });

  test('Module 12: Analytics suite & AI report summary', async () => {
    const res = await fetch(`${baseUrl}/api/reports/analytics-suite?period=monthly`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(res.status, 200);
    const suite = await res.json();
    assert.strictEqual(suite.facility_comparison.length, 2);
    assert.ok(suite.industry_benchmarks);
    assert.ok(suite.energy_analytics.total_kwh >= 100);
    assert.ok(suite.vehicle_analytics.has_data);
    assert.ok(suite.carbon_goal_report);

    const aiRes = await fetch(`${baseUrl}/api/reports/ai-summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({}),
    });
    assert.strictEqual(aiRes.status, 200);
    const aiBody = await aiRes.json();
    assert.ok(aiBody.explanation.summary);
  });

  test('Module 13: Public leaderboard exposes no private user PII', async () => {
    const res = await fetch(`${baseUrl}/api/leaderboard/public?period=monthly`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    const raw = JSON.stringify(body);
    assert.ok(!raw.includes('owner@traco2.test'));
    assert.ok(!raw.includes('password_hash'));
    assert.ok(!raw.includes('user_id'));
  });

  test('Module 14: 14 future capabilities registry, budget, forecast, data quality, ESG readiness, offsets & public profile', async () => {
    const capsRes = await fetch(`${baseUrl}/api/platform/capabilities`);
    assert.strictEqual(capsRes.status, 200);
    const { capabilities } = await capsRes.json();
    assert.strictEqual(capabilities.length, 14);

    const budgetRes = await fetch(`${baseUrl}/api/platform/carbon-budget`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ monthly_budget_kg: 250 }),
    });
    assert.strictEqual(budgetRes.status, 200);
    const budget = await budgetRes.json();
    assert.strictEqual(budget.monthly_budget_kg, 250);
    assert.strictEqual(budget.status, 'within_budget');

    const forecastRes = await fetch(`${baseUrl}/api/platform/forecast`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(forecastRes.status, 200);
    const forecast = await forecastRes.json();
    assert.strictEqual(forecast.supported, true);
    assert.strictEqual(forecast.forecast_months.length, 3);

    const qualityRes = await fetch(`${baseUrl}/api/platform/data-quality`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(qualityRes.status, 200);
    const quality = await qualityRes.json();
    assert.ok(quality.score > 0);

    const esgRes = await fetch(`${baseUrl}/api/platform/esg-readiness`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(esgRes.status, 200);
    const esg = await esgRes.json();
    assert.ok(esg.readiness_pct > 0);

    const offRes = await fetch(`${baseUrl}/api/platform/offsets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ project_name: 'Mangrove Restoration', quantity_kg: 500 }),
    });
    assert.strictEqual(offRes.status, 201);

    const pubOrgRes = await fetch(`${baseUrl}/api/platform/public-profile/${orgId}`);
    assert.strictEqual(pubOrgRes.status, 200);
    const pubOrg = await pubOrgRes.json();
    assert.strictEqual(pubOrg.name, 'Vertex CleanTech');
  });
});
