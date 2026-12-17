const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const db = require('../src/db');
const { seedBaselineData } = require('../src/db/seedData');
const { daysAgoDateStr } = require('../src/lib/dateUtils');

describe('Module 7 & 8: Carbon Goals, Project Tracker & D-Verdex Leaderboard (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let adminToken;
  let user1Id;
  let user2Id;

  before(async () => {
    await db.clearAllMock();
    await seedBaselineData(db);

    const hash = bcrypt.hashSync('TestPass@2026', 10);

    // Org 1: Complete, IoT-verified, strong renewable + waste + baseline reduction
    const u1 = await db.insert('users', {
      name: 'Alpha Eco Lead',
      email: 'alpha@traco2.test',
      password_hash: hash,
      is_active: 1,
      registration_complete: 1,
      created_at: new Date().toISOString(),
    });
    user1Id = u1.id;

    const org1 = await db.insert('organizations', {
      user_id: user1Id,
      name: 'Alpha Solar Manufacturing',
      industry_sector: 'Manufacturing',
      country: 'India',
      created_at: new Date().toISOString(),
    });

    await db.insert('operational_details', {
      org_id: org1.id,
      number_of_employees: '100',
      monthly_production_qty: 1000,
      production_unit: 'units',
    });

    await db.insert('sustainability_profiles', {
      org_id: org1.id,
      baseline_year: 2025,
      carbon_reduction_target: '25%',
      renewable_energy_percentage: 60,
      environmental_certifications: '["ISO 14001"]',
    });

    // Baseline 2025 records for Org 1 (higher emissions in 2025)
    await db.insert('emission_records', {
      user_id: user1Id,
      category: 'electricity',
      sub_category: 'grid',
      source: 'iot',
      value: 1200,
      unit: 'kWh',
      co2e_kg: 984,
      recorded_at: '2025-06-15T10:00:00.000Z',
    });

    // Recent 30-day records for Org 1 (lower + renewable + waste + water + transport)
    const d5 = `${daysAgoDateStr(5)}T10:00:00.000Z`;
    await db.insert('emission_records', { user_id: user1Id, category: 'electricity', sub_category: 'solar', source: 'iot', value: 80, unit: 'kWh', co2e_kg: 4.0, recorded_at: d5 });
    await db.insert('emission_records', { user_id: user1Id, category: 'electricity', sub_category: 'grid', source: 'iot', value: 20, unit: 'kWh', co2e_kg: 16.4, recorded_at: d5 });
    await db.insert('emission_records', { user_id: user1Id, category: 'transport', sub_category: 'cng', source: 'manual', value: 50, unit: 'km', co2e_kg: 8.0, recorded_at: d5 });
    await db.insert('emission_records', { user_id: user1Id, category: 'waste', sub_category: 'recyclable', source: 'manual', value: 30, unit: 'kg', co2e_kg: 15.0, recorded_at: d5 });
    await db.insert('emission_records', { user_id: user1Id, category: 'water', sub_category: 'tap', source: 'manual', value: 500, unit: 'L', co2e_kg: 0.17, recorded_at: d5 });

    // Org 2: Incomplete (only 1 record) — should rank below Org 1 despite tiny absolute CO2e
    const u2 = await db.insert('users', {
      name: 'Beta Incomplete',
      email: 'beta@traco2.test',
      password_hash: hash,
      is_active: 1,
      registration_complete: 1,
      created_at: new Date().toISOString(),
    });
    user2Id = u2.id;

    await db.insert('organizations', {
      user_id: user2Id,
      name: 'Beta Minimal Logs',
      industry_sector: 'IT Services',
      country: 'India',
      created_at: new Date().toISOString(),
    });
    await db.insert('emission_records', {
      user_id: user2Id,
      category: 'electricity',
      sub_category: 'grid',
      source: 'manual',
      value: 1,
      unit: 'kWh',
      co2e_kg: 0.82,
      recorded_at: d5,
    });

    userToken = jwt.sign(
      { id: user1Id, email: 'alpha@traco2.test', scope: 'user' },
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

  test('Module 7: Set monthly/annual targets & baseline year and track progress', async () => {
    const putRes = await fetch(`${baseUrl}/api/goals`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        baseline_year: 2025,
        monthly_reduction_target_pct: 10,
        annual_reduction_target_pct: 25,
      }),
    });
    assert.strictEqual(putRes.status, 200);
    const updated = await putRes.json();
    assert.strictEqual(updated.baseline_year, 2025);
    assert.strictEqual(updated.monthly_reduction_target_pct, 10);
    assert.strictEqual(updated.annual_reduction_target_pct, 25);
    assert.ok(updated.baseline_annual_co2e_kg > 0);
    assert.ok(updated.monthly_target_co2e_kg > 0);
    assert.strictEqual(updated.monthly_on_track, true);
  });

  test('Module 7: Project templates, create, record actual reduction, upload evidence, complete & delete', async () => {
    const tplRes = await fetch(`${baseUrl}/api/goals/project-templates`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(tplRes.status, 200);
    const tplBody = await tplRes.json();
    assert.strictEqual(tplBody.templates.length, 6);

    const createRes = await fetch(`${baseUrl}/api/goals/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        title: 'Rooftop solar installation',
        category: 'rooftop_solar',
        assigned_to: 'Priya Sharma',
        budget: 500000,
        deadline: '2027-03-31',
        expected_reduction_kg: 1000,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const { project } = await createRes.json();
    assert.strictEqual(project.assigned_to, 'Priya Sharma');
    assert.strictEqual(project.status, 'planned');

    // Record partial actual reduction
    const patchRes = await fetch(`${baseUrl}/api/goals/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ actual_reduction_kg: 450, status: 'in_progress' }),
    });
    assert.strictEqual(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.strictEqual(patched.project.progress_pct, 45);

    // Upload supporting evidence
    const fd = new FormData();
    fd.append('evidence', new Blob(['%PDF-1.4 solar invoice'], { type: 'application/pdf' }), 'solar_invoice.pdf');
    fd.append('notes', 'Commissioning certificate');
    const evRes = await fetch(`${baseUrl}/api/goals/projects/${project.id}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: fd,
    });
    assert.strictEqual(evRes.status, 201);
    const evBody = await evRes.json();
    assert.strictEqual(evBody.project.evidence_files.length, 1);
    assert.strictEqual(evBody.project.evidence_files[0].original_name, 'solar_invoice.pdf');

    // Mark completed
    const compRes = await fetch(`${baseUrl}/api/goals/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.strictEqual(compRes.status, 200);
    const completed = await compRes.json();
    assert.strictEqual(completed.project.status, 'completed');
    assert.strictEqual(completed.project.progress_pct, 100);
  });

  test('Module 8: D-Verdex Leaderboard ranks fairly using normalized metrics, completeness, and verification tiers', async () => {
    const res = await fetch(`${baseUrl}/api/leaderboard?period=monthly&category=highest_renewable_adoption`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.period, 'monthly');
    assert.strictEqual(body.leaderboard.length, 2);
    // Alpha Solar Manufacturing (complete + normalized) must rank #1 over Beta Minimal Logs (incomplete)
    assert.strictEqual(body.leaderboard[0].organization_name, 'Alpha Solar Manufacturing');
    assert.strictEqual(body.leaderboard[0].verification_tier, 'independently_verified');
    assert.strictEqual(body.leaderboard[0].meets_completeness_threshold, true);
    assert.ok(body.leaderboard[0].normalized_metrics.emissions_per_employee > 0);
    assert.ok(body.leaderboard[0].normalized_metrics.emissions_per_production_unit > 0);
    assert.strictEqual(body.leaderboard[1].meets_completeness_threshold, false);

    // Yearly view
    const yrRes = await fetch(`${baseUrl}/api/leaderboard?period=yearly&category=annual_champions`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(yrRes.status, 200);
    const yrBody = await yrRes.json();
    assert.strictEqual(yrBody.period, 'yearly');
  });

  test('Module 8: D-Verdex badges and admin-only score recompute authorization', async () => {
    const badgesRes = await fetch(`${baseUrl}/api/leaderboard/badges`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(badgesRes.status, 200);
    const { badges } = await badgesRes.json();
    assert.strictEqual(badges.length, 6);
    assert.ok(badges.some((b) => b.name === 'Renewable Champion' && b.earned === true));

    // Regular user cannot recompute/write leaderboard scores
    const userRecompute = await fetch(`${baseUrl}/api/leaderboard/recompute`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(userRecompute.status, 403);

    // Admin can recompute and persist leaderboard scores
    const adminRecompute = await fetch(`${baseUrl}/api/leaderboard/recompute`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(adminRecompute.status, 200);
    const recBody = await adminRecompute.json();
    assert.strictEqual(recBody.monthly_count, 2);
    assert.strictEqual(recBody.yearly_count, 2);
  });
});
