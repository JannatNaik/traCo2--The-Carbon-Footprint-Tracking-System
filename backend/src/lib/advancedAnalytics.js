const defaultDb = require('../db');
const { computeOrganizationAnalytics } = require('./sustainabilityAnalytics');
const { getCarbonGoals, listProjects } = require('./goalsProjects');
const { computeAllOrganizationScores } = require('./dVerdexLeaderboard');

function round2(n) {
  return parseFloat((Number(n) || 0).toFixed(2));
}

async function computeAnalyticsSuite(userId, period = 'monthly', database = defaultDb) {
  const uid = database.normalizeId(userId);
  const [
    baseAnalytics,
    goals,
    projectsData,
    org,
    userRecords,
    allOrgScores,
  ] = await Promise.all([
    computeOrganizationAnalytics(uid, database),
    getCarbonGoals(uid, database),
    listProjects(uid, database),
    database.findOne('organizations', 'user_id', uid),
    database.findMany('emission_records', 'user_id', uid),
    computeAllOrganizationScores(period === 'yearly' ? 'yearly' : 'monthly', database),
  ]);

  // Facility comparisons
  const facilityComparison = [];
  if (org) {
    const facs = (await database.findMany('facilities', 'org_id', org.id)).filter(
      (f) => f.is_active === 1 || f.is_active === true
    );
    const totalOrgCo2 = userRecords.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
    for (const f of facs) {
      const fCo2 = userRecords
        .filter((r) => database.normalizeId(r.facility_id) === database.normalizeId(f.id))
        .reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
      facilityComparison.push({
        id: f.id,
        name: f.name,
        type: f.type,
        location: f.location || f.city || '',
        co2e_kg: round2(fCo2),
        share_pct: totalOrgCo2 > 0 ? round2((fCo2 / totalOrgCo2) * 100) : 0,
      });
    }
  }

  // Industry benchmarks
  const myScoreEntry = allOrgScores.find((e) => e.user_id === uid) || null;
  const sector = org?.industry_sector || myScoreEntry?.industry_sector || null;
  const peers = sector
    ? allOrgScores.filter((e) => String(e.industry_sector || '').toLowerCase() === String(sector).toLowerCase())
    : allOrgScores;

  const avgComposite = peers.length > 0
    ? round2(peers.reduce((s, p) => s + (p.composite_score || 0), 0) / peers.length)
    : 0;
  const avgRenewable = peers.length > 0
    ? round2(peers.reduce((s, p) => s + (p.normalized_metrics?.renewable_adoption_pct || 0), 0) / peers.length)
    : 0;
  const empPeers = peers.filter((p) => p.normalized_metrics?.emissions_per_employee !== null);
  const avgPerEmployee = empPeers.length > 0
    ? round2(empPeers.reduce((s, p) => s + p.normalized_metrics.emissions_per_employee, 0) / empPeers.length)
    : null;

  const industryBenchmarks = {
    industry_sector: sector || 'All Sectors',
    peer_count: peers.length,
    industry_avg_composite_score: avgComposite,
    my_composite_score: myScoreEntry?.composite_score ?? null,
    industry_avg_renewable_pct: avgRenewable,
    my_renewable_pct: baseAnalytics.electricity_analysis.renewable_share_pct,
    industry_avg_emissions_per_employee: avgPerEmployee,
    my_emissions_per_employee: myScoreEntry?.normalized_metrics?.emissions_per_employee ?? null,
  };

  return {
    period,
    generated_at: new Date().toISOString(),
    monthly_report: baseAnalytics.monthly_report,
    annual_summary: {
      total_co2e_kg: baseAnalytics.totals.total_co2e_kg,
      by_scope: baseAnalytics.totals.by_scope,
      months_tracked: baseAnalytics.month_on_month.series.length,
      monthly_series: baseAnalytics.month_on_month.series,
      trend_direction: baseAnalytics.month_on_month.trend_direction,
    },
    facility_comparison: facilityComparison,
    industry_benchmarks: industryBenchmarks,
    category_analysis: baseAnalytics.category_breakdown,
    vehicle_analytics: baseAnalytics.fuel_efficiency_analysis,
    energy_analytics: baseAnalytics.electricity_analysis,
    renewable_statistics: {
      renewable_kwh: baseAnalytics.electricity_analysis.renewable_kwh,
      non_renewable_kwh: baseAnalytics.electricity_analysis.non_renewable_kwh,
      renewable_share_pct: baseAnalytics.electricity_analysis.renewable_share_pct,
      target_pct: baseAnalytics.targets_and_org.renewable_energy_target_pct,
      gap_pct: baseAnalytics.targets_and_org.renewable_gap_pct,
    },
    carbon_goal_report: {
      goals,
      projects_summary: projectsData.summary,
    },
  };
}

module.exports = { computeAnalyticsSuite };
