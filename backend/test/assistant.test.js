const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const db = require('../src/db');
const { seedBaselineData } = require('../src/db/seedData');
const { validateRecommendation } = require('../src/lib/aiValidator');

describe('Module 6: AI Sustainability Assistant (TDD)', () => {
  let server;
  let baseUrl;
  let userToken;
  let testUserId;

  before(async () => {
    await db.clearAllMock();
    await seedBaselineData(db);

    const passwordHash = bcrypt.hashSync('TestPass@2026', 10);
    const createdUser = await db.insert('users', {
      name: 'Org Sustainability Lead',
      email: 'org.lead@traco2.test',
      password_hash: passwordHash,
      is_active: 1,
      registration_complete: 1,
      created_at: new Date().toISOString(),
    });
    testUserId = createdUser.id;

    await db.setByKey('user_profile', testUserId, {
      user_id: testUserId,
      vehicle_type: 'Fleet Van',
      fuel_type: 'diesel',
      vehicle_mileage_kmpl: 12,
      location: 'Bengaluru, India',
    });

    const org = await db.insert('organizations', {
      user_id: testUserId,
      name: 'GreenTech Logistics',
      industry_sector: 'Logistics',
      created_at: new Date().toISOString(),
    });

    await db.insert('sustainability_profiles', {
      org_id: org.id,
      carbon_reduction_target: '25% by 2028',
      renewable_energy_percentage: 60,
      baseline_year: 2025,
    });

    // Seed multi-month historical records + an electricity spike for anomaly detection
    const records = [
      // Month 1 (2026-10)
      { category: 'electricity', sub_category: 'grid', value: 100, unit: 'kWh', co2e_kg: 82.0, scope: 'scope_2', recorded_at: '2026-10-05T10:00:00.000Z' },
      { category: 'electricity', sub_category: 'solar', value: 50, unit: 'kWh', co2e_kg: 2.5, scope: 'scope_2', recorded_at: '2026-10-12T10:00:00.000Z' },
      { category: 'transport', sub_category: 'diesel', value: 120, unit: 'km', co2e_kg: 26.8, scope: 'scope_1', recorded_at: '2026-10-15T10:00:00.000Z' },
      { category: 'waste', sub_category: 'general', value: 20, unit: 'kg', co2e_kg: 50.0, scope: 'scope_3', recorded_at: '2026-10-18T10:00:00.000Z' },
      // Month 2 (2026-11) — includes normal electricity + 1 huge spike
      { category: 'electricity', sub_category: 'grid', value: 110, unit: 'kWh', co2e_kg: 90.2, scope: 'scope_2', recorded_at: '2026-11-02T10:00:00.000Z' },
      { category: 'electricity', sub_category: 'grid', value: 105, unit: 'kWh', co2e_kg: 86.1, scope: 'scope_2', recorded_at: '2026-11-08T10:00:00.000Z' },
      { category: 'electricity', sub_category: 'grid', value: 115, unit: 'kWh', co2e_kg: 94.3, scope: 'scope_2', recorded_at: '2026-11-14T10:00:00.000Z' },
      { category: 'electricity', sub_category: 'grid', value: 650, unit: 'kWh', co2e_kg: 533.0, scope: 'scope_2', recorded_at: '2026-11-22T10:00:00.000Z' },
      { category: 'fuel', sub_category: 'diesel_stationary', value: 30, unit: 'L', co2e_kg: 80.4, scope: 'scope_1', recorded_at: '2026-11-20T10:00:00.000Z' },
      { category: 'waste', sub_category: 'recyclable', value: 15, unit: 'kg', co2e_kg: 7.5, scope: 'scope_3', recorded_at: '2026-11-25T10:00:00.000Z' },
    ];

    for (const r of records) {
      await db.insert('emission_records', {
        user_id: testUserId,
        source: 'manual',
        ...r,
      });
    }

    userToken = jwt.sign(
      { id: testUserId, email: 'org.lead@traco2.test', scope: 'user' },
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

  test('GET /api/assistant/analytics computes verified stats, anomalies, and PII-free summary', async () => {
    const res = await fetch(`${baseUrl}/api/assistant/analytics`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.analytics.highest_emission_category.category, 'electricity');
    assert.strictEqual(body.analytics.month_on_month.series.length, 2);
    assert.ok(body.analytics.electricity_analysis.total_kwh > 0);
    assert.ok(body.analytics.electricity_analysis.renewable_share_pct > 0);
    assert.ok(body.analytics.fuel_efficiency_analysis.has_data);
    assert.ok(body.analytics.waste_analysis.diversion_rate_pct > 0);
    assert.ok(body.analytics.unusual_consumption.length >= 1);
    assert.strictEqual(body.analytics.unusual_consumption[0].category, 'electricity');

    // Verify minimal summary contains no PII
    const summaryStr = JSON.stringify(body.minimal_summary);
    assert.ok(!summaryStr.includes('org.lead@traco2.test'));
    assert.ok(!summaryStr.includes('password_hash'));
  });

  test('Validator enforces schema, removes guaranteed claims, and nulls impact when no data', () => {
    const rec = validateRecommendation(
      {
        category: 'electricity',
        finding: 'Grid usage is high.',
        evidence: '100 kWh recorded.',
        recommendation: 'Switch to solar for guaranteed 100% savings.',
        priority: 'HIGH',
        implementation_difficulty: 'Easy',
        expected_impact_range: '50 - 80 kg CO2e',
        assumptions: ['Assumes rooftop availability'],
        confidence_level: 'high',
      },
      { data_coverage: { total_records: 10 } }
    );

    assert.strictEqual(rec.priority, 'high');
    assert.strictEqual(rec.implementation_difficulty, 'easy');
    assert.strictEqual(rec.status, 'new');
    assert.ok(!/guaranteed/i.test(rec.recommendation));
    assert.ok(rec.date_generated);

    const noDataRec = validateRecommendation(
      {
        finding: 'No data.',
        evidence: '0 records.',
        recommendation: 'Log data.',
        expected_impact_range: '50 kg CO2e',
      },
      { data_coverage: { total_records: 0 } }
    );
    assert.strictEqual(noDataRec.expected_impact_range, null);
    assert.strictEqual(noDataRec.confidence_level, 'low');
  });

  test('POST /api/assistant/analyze saves structured recommendations and PATCH tracks lifecycle status', async () => {
    const res = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.ok(body.count >= 4);

    const first = body.recommendations[0];
    for (const field of [
      'finding', 'evidence', 'recommendation', 'priority',
      'implementation_difficulty', 'expected_impact_range',
      'assumptions', 'confidence_level', 'date_generated', 'status',
    ]) {
      assert.ok(Object.prototype.hasOwnProperty.call(first, field), `Missing field ${field}`);
    }
    assert.strictEqual(first.status, 'new');

    // Transition: accepted -> in progress -> completed
    for (const nextStatus of ['accepted', 'in progress', 'completed']) {
      const patchRes = await fetch(`${baseUrl}/api/assistant/recommendations/${first.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ status: nextStatus, user_notes: `Moved to ${nextStatus}` }),
      });
      assert.strictEqual(patchRes.status, 200);
      const patched = await patchRes.json();
      const expected = nextStatus === 'in progress' ? 'in_progress' : nextStatus;
      assert.strictEqual(patched.recommendation.status, expected);
    }

    // Invalid status rejected
    const badRes = await fetch(`${baseUrl}/api/assistant/recommendations/${first.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ status: 'archived' }),
    });
    assert.strictEqual(badRes.status, 400);

    // Filter list
    const listRes = await fetch(`${baseUrl}/api/assistant/recommendations?status=completed`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.strictEqual(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(listBody.recommendations.some((r) => r.id === first.id));
  });

  test('POST /api/assistant/monthly-report explains verified monthly metrics', async () => {
    const res = await fetch(`${baseUrl}/api/assistant/monthly-report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ month: '2026-11' }),
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.month, '2026-11');
    assert.ok(body.verified_metrics.total_co2e_kg > 0);
    assert.ok(body.explanation.summary.includes('2026-11'));
    assert.ok(body.explanation.disclaimer);
  });

  test('POST /api/assistant/what-if computes exact backend CO2e delta for solar_shift and waste_diversion', async () => {
    const solarRes = await fetch(`${baseUrl}/api/assistant/what-if`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ scenario_type: 'solar_shift', percentage: 50 }),
    });
    assert.strictEqual(solarRes.status, 200);
    const solarBody = await solarRes.json();
    assert.strictEqual(solarBody.scenario.supported, true);
    assert.ok(solarBody.scenario.estimated_reduction_kg > 0);
    assert.ok(solarBody.scenario.projected_total_co2e_kg < solarBody.scenario.baseline_total_co2e_kg);

    const wasteRes = await fetch(`${baseUrl}/api/assistant/what-if`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ scenario_type: 'waste_diversion', percentage: 50 }),
    });
    assert.strictEqual(wasteRes.status, 200);
    const wasteBody = await wasteRes.json();
    assert.strictEqual(wasteBody.scenario.supported, true);
    // 50% of 20 kg general waste = 10 kg; factor diff = 2.5 - 0.5 = 2.0 => 20 kg CO2e saved
    assert.strictEqual(wasteBody.scenario.estimated_reduction_kg, 20);
  });

  test('POST /api/assistant/ask answers grounded questions and validates empty input', async () => {
    const badRes = await fetch(`${baseUrl}/api/assistant/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ question: '   ' }),
    });
    assert.strictEqual(badRes.status, 400);

    const res = await fetch(`${baseUrl}/api/assistant/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ question: 'What is my highest emission category?' }),
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.answer.toLowerCase().includes('electricity'));
    assert.ok(Array.isArray(body.evidence_used));
    assert.ok(body.disclaimer);
  });
});
