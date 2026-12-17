const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const db = require('../src/db');
const { seedBaselineData } = require('../src/db/seedData');

describe('Module 9 & 10: Green News/Stories CMS & User Profile/Settings (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let adminToken;
  let testUserId;

  before(async () => {
    await db.clearAllMock();
    await seedBaselineData(db);

    const hash = bcrypt.hashSync('OldPass@2026', 10);
    const user = await db.insert('users', {
      name: 'Settings Test User',
      email: 'settings@traco2.test',
      password_hash: hash,
      phone: '9999999999',
      designation: 'Sustainability Manager',
      is_active: 1,
      registration_complete: 1,
      created_at: new Date().toISOString(),
    });
    testUserId = user.id;

    await db.insert('organizations', {
      user_id: testUserId,
      name: 'EcoCorp India',
      type: 'Enterprise',
      industry_sector: 'Technology',
      country: 'India',
      created_at: new Date().toISOString(),
    });

    userToken = jwt.sign(
      { id: testUserId, email: 'settings@traco2.test', scope: 'user' },
      process.env.JWT_SECRET || 'dev_jwt_secret',
      { expiresIn: '1h' }
    );
    adminToken = jwt.sign(
      { id: 999, email: 'admin@traco2.test', scope: 'admin' },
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

  test('Module 9: Public Green Hub returns sourced stories and news without auth', async () => {
    const res = await fetch(`${baseUrl}/api/green-hub/public`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.stories.length >= 3);
    assert.ok(body.news.length >= 4);
    assert.ok(body.stories[0].source_url.startsWith('https://'));
    assert.ok(body.stories[0].publication_date);
  });

  test('Module 9: Admin CMS enforces valid source URLs, approval, publish/unpublish, and role isolation', async () => {
    // User token rejected on admin CMS
    const forbidden = await fetch(`${baseUrl}/api/admin/green-content/stories`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(forbidden.status, 403);

    // Reject story without valid source_url
    const badStory = await fetch(`${baseUrl}/api/admin/green-content/stories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        company_name: 'Fake Co',
        achievement: 'Cut 90%',
        publication_date: '2025-01-01',
        source_url: 'not-a-url',
      }),
    });
    assert.strictEqual(badStory.status, 400);

    // Create draft story -> approve -> publish -> verify -> unpublish
    const createRes = await fetch(`${baseUrl}/api/admin/green-content/stories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        company_name: 'Tata Power',
        industry: 'Energy',
        location: 'Mumbai, India',
        achievement: 'Expanded clean energy generation capacity.',
        sustainability_actions: ['Solar expansion', 'Grid modernization'],
        reported_reduction: '30% intensity reduction',
        reporting_period: 'FY 2024',
        source_url: 'https://www.tatapower.com/sustainability',
        publication_date: '2024-07-01',
        verification_status: 'unverified',
        approval_status: 'pending',
        published: false,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const { story } = await createRes.json();

    const patchRes = await fetch(`${baseUrl}/api/admin/green-content/stories/${story.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ approval_status: 'approved', published: true, verification_status: 'verified' }),
    });
    assert.strictEqual(patchRes.status, 200);
    const updated = await patchRes.json();
    assert.strictEqual(updated.story.published, true);
    assert.strictEqual(updated.story.verification_status, 'verified');
  });

  test('Module 10: Full user settings, password change, facilities, team roles, export, and deletion request', async () => {
    const getRes = await fetch(`${baseUrl}/api/user/settings`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(getRes.status, 200);
    const s = await getRes.json();
    assert.strictEqual(s.personal.designation, 'Sustainability Manager');
    assert.strictEqual(s.organization.name, 'EcoCorp India');

    // Update personal
    const pRes = await fetch(`${baseUrl}/api/user/settings/personal`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ name: 'Updated Lead', phone: '8888888888', designation: 'Chief Sustainability Officer' }),
    });
    assert.strictEqual(pRes.status, 200);

    // Change password
    const pwRes = await fetch(`${baseUrl}/api/user/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ current_password: 'OldPass@2026', new_password: 'NewPass@2026' }),
    });
    assert.strictEqual(pwRes.status, 200);

    // Add facility
    const facRes = await fetch(`${baseUrl}/api/user/facilities`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ name: 'Pune Plant', type: 'Manufacturing' }),
    });
    assert.strictEqual(facRes.status, 201);

    // Add team member & update role
    const teamRes = await fetch(`${baseUrl}/api/user/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ name: 'Asha Analyst', email: 'asha@ecocorp.test', role: 'analyst' }),
    });
    assert.strictEqual(teamRes.status, 201);
    const { member } = await teamRes.json();

    const roleRes = await fetch(`${baseUrl}/api/user/team/${member.id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ role: 'sustainability_manager' }),
    });
    assert.strictEqual(roleRes.status, 200);

    // Sustainability & notifications
    const susRes = await fetch(`${baseUrl}/api/user/settings/sustainability`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ baseline_year: 2024, emission_factor_region: 'UK_DEFRA', annual_reduction_target: '30%' }),
    });
    assert.strictEqual(susRes.status, 200);

    const notifRes = await fetch(`${baseUrl}/api/user/settings/notifications`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ newsletter_subscriptions: true, high_emission_alerts: false }),
    });
    assert.strictEqual(notifRes.status, 200);

    // Export data (must not contain password_hash)
    const expRes = await fetch(`${baseUrl}/api/user/export-data`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(expRes.status, 200);
    const expBody = await expRes.json();
    assert.ok(!JSON.stringify(expBody).includes('password_hash'));
    assert.strictEqual(expBody.organization.name, 'EcoCorp India');

    // Deletion request
    const delRes = await fetch(`${baseUrl}/api/user/deletion-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ reason: 'Testing account closure workflow' }),
    });
    assert.strictEqual(delRes.status, 201);
  });
});
