const defaultDb = require('../db');
const { computeOrganizationAnalytics } = require('./sustainabilityAnalytics');
const { getCarbonGoals } = require('./goalsProjects');
const { getLeaderboard } = require('./dVerdexLeaderboard');
const { nowIso, daysAgoDateStr, isDateOnOrAfter } = require('./dateUtils');

const FUTURE_CAPABILITIES_REGISTRY = [
  { key: 'carbon_budget', name: 'Carbon Budget', status: 'active', endpoint: '/api/platform/carbon-budget' },
  { key: 'carbon_forecasting', name: 'Carbon Forecasting', status: 'active', endpoint: '/api/platform/forecast' },
  { key: 'what_if_simulator', name: 'What-If Carbon Simulator', status: 'active', endpoint: '/api/assistant/what-if' },
  { key: 'green_challenges', name: 'Green Challenges', status: 'active', endpoint: '/api/rewards/challenges' },
  { key: 'sustainability_certificates', name: 'Sustainability Certificates', status: 'active', endpoint: '/api/platform/certificates' },
  { key: 'carbon_hotspot_maps', name: 'Carbon Hotspot Maps', status: 'active', endpoint: '/api/platform/hotspots' },
  { key: 'supplier_sustainability', name: 'Supplier Sustainability', status: 'active', endpoint: '/api/platform/suppliers' },
  { key: 'green_marketplace', name: 'Green Marketplace', status: 'active', endpoint: '/api/platform/marketplace' },
  { key: 'carbon_offset_records', name: 'Carbon Offset Records', status: 'active', endpoint: '/api/platform/offsets' },
  { key: 'public_org_profiles', name: 'Public Organization Sustainability Profiles', status: 'active', endpoint: '/api/platform/public-profile/:orgId' },
  { key: 'multi_facility_management', name: 'Multi-Facility Management', status: 'active', endpoint: '/api/user/facilities' },
  { key: 'data_quality_score', name: 'Data Quality Score', status: 'active', endpoint: '/api/platform/data-quality' },
  { key: 'sustainability_audit_logs', name: 'Sustainability Audit Logs', status: 'active', endpoint: '/api/user/audit-history' },
  { key: 'esg_readiness_reports', name: 'ESG Readiness Reports', status: 'active', endpoint: '/api/platform/esg-readiness' },
];

const MARKETPLACE_CATALOG = [
  { id: 'mkt-1', category: 'Renewable Energy', title: 'Commercial Rooftop Solar PPA', provider: 'CleanGrid Partners', estimated_impact: '0.05 kg CO2e/kWh vs 0.82 grid' },
  { id: 'mkt-2', category: 'Carbon Offsets', title: 'Verified Afforestation & Soil Carbon Credits', provider: 'Gold Standard Registry', estimated_impact: '1,000 kg CO2e/credit' },
  { id: 'mkt-3', category: 'IoT Hardware', title: 'ESP32 Smart Energy & Sub-Metering Kit', provider: 'traCO2 Hardware', estimated_impact: 'Real-time Scope 2 telemetry' },
  { id: 'mkt-4', category: 'Fleet Electrification', title: 'EV Fleet Charging & Route Telemetry', provider: 'VoltFleet India', estimated_impact: 'Zero tailpipe Scope 1 emissions' },
];

function round2(n) {
  return parseFloat((Number(n) || 0).toFixed(2));
}

async function getCarbonBudget(userId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const [saved, goals, records] = await Promise.all([
    database.getByKey('carbon_budgets', uid),
    getCarbonGoals(uid, database),
    database.findMany('emission_records', 'user_id', uid),
  ]);

  const cutoff30 = daysAgoDateStr(30);
  const spent30 = round2(
    records.filter((r) => isDateOnOrAfter(r.recorded_at, cutoff30)).reduce((s, r) => s + Number(r.co2e_kg || 0), 0)
  );
  const monthlyBudget = saved?.monthly_budget_kg ?? goals.monthly_target_co2e_kg ?? 500;
  const remaining = round2(monthlyBudget - spent30);

  return {
    monthly_budget_kg: monthlyBudget,
    annual_budget_kg: saved?.annual_budget_kg ?? goals.annual_target_co2e_kg ?? round2(monthlyBudget * 12),
    spent_30d_kg: spent30,
    remaining_30d_kg: remaining,
    utilization_pct: monthlyBudget > 0 ? round2((spent30 / monthlyBudget) * 100) : 0,
    status: remaining >= 0 ? 'within_budget' : 'over_budget',
    updated_at: saved?.updated_at || null,
  };
}

async function setCarbonBudget(userId, input = {}, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const monthly = Number(input.monthly_budget_kg);
  if (!Number.isFinite(monthly) || monthly <= 0) {
    const err = new Error('monthly_budget_kg must be a positive number');
    err.statusCode = 400;
    throw err;
  }
  const annual = input.annual_budget_kg ? Number(input.annual_budget_kg) : round2(monthly * 12);
  await database.setByKey('carbon_budgets', uid, {
    user_id: uid,
    monthly_budget_kg: round2(monthly),
    annual_budget_kg: round2(annual),
    updated_at: nowIso(),
  });
  return getCarbonBudget(uid, database);
}

async function computeCarbonForecast(userId, database = defaultDb) {
  const analytics = await computeOrganizationAnalytics(userId, database);
  const series = analytics.month_on_month.series;
  if (series.length === 0) {
    return { supported: false, reason: 'No historical monthly data available for forecasting.', forecast_months: [] };
  }

  // Simple linear trend over available months
  const vals = series.map((m) => m.total_co2e_kg);
  const n = vals.length;
  let slope = 0;
  if (n >= 2) {
    const avgX = (n - 1) / 2;
    const avgY = vals.reduce((s, v) => s + v, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - avgX) * (vals[i] - avgY);
      den += (i - avgX) * (i - avgX);
    }
    slope = den > 0 ? num / den : 0;
  }

  const lastVal = vals[n - 1];
  const lastMonth = series[n - 1].month;
  const [y, m] = lastMonth.split('-').map(Number);

  const forecast = [];
  for (let k = 1; k <= 3; k++) {
    const d = new Date(Date.UTC(y, m - 1 + k, 1));
    forecast.push({
      month: d.toISOString().slice(0, 7),
      projected_co2e_kg: round2(Math.max(0, lastVal + slope * k)),
    });
  }

  return {
    supported: true,
    based_on_months: n,
    monthly_trend_slope_kg: round2(slope),
    forecast_months: forecast,
  };
}

async function computeDataQualityAndEsgReadiness(userId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const [analytics, org, records, projects, goals] = await Promise.all([
    computeOrganizationAnalytics(uid, database),
    database.findOne('organizations', 'user_id', uid),
    database.findMany('emission_records', 'user_id', uid),
    database.findMany('sustainability_projects', 'user_id', uid),
    getCarbonGoals(uid, database),
  ]);

  const iotCount = records.filter((r) => r.source === 'iot' || r.source === 'hardware').length;
  const iotSharePct = records.length > 0 ? round2((iotCount / records.length) * 100) : 0;
  const categoryCount = analytics.category_breakdown.length;
  const recencyScore = records.length > 0 ? 30 : 0;
  const coverageScore = Math.min(40, categoryCount * 10);
  const iotScore = Math.min(30, Math.round(iotSharePct * 0.3));
  const dataQualityScore = Math.min(100, recencyScore + coverageScore + iotScore);

  const hasScope1 = analytics.totals.by_scope.scope_1 > 0;
  const hasScope2 = analytics.totals.by_scope.scope_2 > 0;
  const hasScope3 = analytics.totals.by_scope.scope_3 > 0;
  const hasTargets = Boolean(goals.baseline_year && (goals.annual_reduction_target_pct || goals.monthly_reduction_target_pct));

  const checklist = [
    { item: 'Organization Profile Registered', complete: Boolean(org) },
    { item: 'Scope 1 Emissions Tracked', complete: hasScope1 },
    { item: 'Scope 2 Emissions Tracked', complete: hasScope2 },
    { item: 'Scope 3 Emissions Tracked', complete: hasScope3 },
    { item: 'Baseline Year & Reduction Targets Defined', complete: hasTargets },
    { item: 'Active Mitigation Projects Recorded', complete: projects.length > 0 },
  ];
  const readinessPct = round2((checklist.filter((c) => c.complete).length / checklist.length) * 100);

  return {
    data_quality: {
      score: dataQualityScore,
      total_records: records.length,
      categories_covered: categoryCount,
      iot_verified_share_pct: iotSharePct,
    },
    esg_readiness: {
      readiness_pct: readinessPct,
      checklist,
    },
  };
}

async function getPublicOrgProfile(orgId, database = defaultDb) {
  const oid = database.normalizeId(orgId);
  const org = await database.getById('organizations', oid);
  if (!org) return null;
  const lb = await getLeaderboard({ period: 'monthly' }, database);
  const entry = lb.leaderboard.find((e) => database.normalizeId(e.org_id) === oid) || null;
  return {
    org_id: org.id,
    name: org.name,
    industry_sector: org.industry_sector,
    country: org.country || null,
    verification_tier: entry?.verification_tier || 'self_reported',
    composite_score: entry?.composite_score ?? 0,
    normalized_metrics: entry?.normalized_metrics || {},
    badges_earned: entry?.badges_earned || [],
  };
}

module.exports = {
  FUTURE_CAPABILITIES_REGISTRY,
  MARKETPLACE_CATALOG,
  getCarbonBudget,
  setCarbonBudget,
  computeCarbonForecast,
  computeDataQualityAndEsgReadiness,
  getPublicOrgProfile,
};
