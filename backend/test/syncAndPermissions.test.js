const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { seedBaselineData } = require('../src/db/seedData');
const { calculateCO2e } = require('../src/lib/co2Calculator');
const { upsertCarbonGoals } = require('../src/lib/goalsProjects');
const { hasPermission } = require('../src/lib/teamManagement');
const { computeOrganizationAnalytics, calculateWhatIfScenario } = require('../src/lib/sustainabilityAnalytics');

describe('Calculations, Permissions, Synchronization & Audit Logs (TDD)', () => {
  let userId;
  let orgId;
  let spId;

  before(async () => {
    await db.clearAllMock();
    await seedBaselineData(db);

    const user = await db.insert('users', {
      name: 'Sync Test User',
      email: 'sync@traco2.test',
      password_hash: 'hash',
      is_active: 1,
      created_at: new Date().toISOString(),
    });
    userId = user.id;

    const org = await db.insert('organizations', {
      user_id: userId,
      name: 'Sync Org',
      industry_sector: 'Manufacturing',
      created_at: new Date().toISOString(),
    });
    orgId = org.id;

    const sp = await db.insert('sustainability_profiles', {
      org_id: orgId,
      baseline_year: 2023,
      carbon_reduction_target: '10%',
    });
    spId = sp.id;
  });

  test('CO2e calculation & What-If scenario math match verified DB factors', async () => {
    const gridCo2 = await calculateCO2e('electricity', 'grid', 100, db);
    assert.strictEqual(gridCo2, 82);

    await db.insert('emission_records', {
      user_id: userId,
      category: 'electricity',
      sub_category: 'grid',
      source: 'manual',
      value: 100,
      unit: 'kWh',
      co2e_kg: gridCo2,
      scope: 'scope_2',
      recorded_at: new Date().toISOString(),
    });

    const analytics = await computeOrganizationAnalytics(userId, db);
    const whatIf = await calculateWhatIfScenario(analytics, { scenario_type: 'solar_shift', percentage: 100 }, db);
    // 100 kWh shifted from 0.82 to 0.05 solar = 77 kg CO2e saved
    assert.strictEqual(whatIf.supported, true);
    assert.strictEqual(whatIf.estimated_reduction_kg, 77);
  });

  test('RBAC & facility-level permission enforcement', () => {
    assert.strictEqual(hasPermission('organization_owner', 'manage_team'), true);
    assert.strictEqual(hasPermission('sustainability_manager', 'manage_goals'), true);
    assert.strictEqual(hasPermission('sustainability_manager', 'manage_team'), false);
    assert.strictEqual(hasPermission('facility_manager', 'write', 10, [10, 11]), true);
    assert.strictEqual(hasPermission('facility_manager', 'write', 12, [10, 11]), false);
    assert.strictEqual(hasPermission('analyst', 'export_data'), true);
    assert.strictEqual(hasPermission('viewer', 'write'), false);
    assert.strictEqual(hasPermission('viewer', 'read'), true);
  });

  test('Carbon goals synchronize to sustainability_profiles and emit platform audit logs', async () => {
    await upsertCarbonGoals(
      userId,
      { baseline_year: 2025, monthly_reduction_target_pct: 12, annual_reduction_target_pct: 30 },
      db
    );

    const sp = await db.getById('sustainability_profiles', spId);
    assert.strictEqual(sp.baseline_year, 2025);
    assert.strictEqual(sp.carbon_reduction_target, '30% annual');

    const logs = await db.findMany('platform_audit_logs', 'user_id', userId);
    assert.ok(logs.some((l) => l.entity_type === 'carbon_goals' && l.action === 'update'));
  });
});
