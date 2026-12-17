const defaultDb = require('../db');
const { daysAgoDateStr, isDateBetween, isDateOnOrAfter, toDateStr, nowIso } = require('./dateUtils');

const RENEWABLE_SUBCATS = new Set(['solar', 'wind', 'hydroelectric', 'renewable', 'solar_ppa', 'wind_ppa', 'rec_purchased']);

const DVERDEX_BADGES = [
  {
    key: 'green_pioneer',
    name: 'Green Pioneer',
    icon: '🌱',
    description: 'Completed organization sustainability profile and logged verified multi-category emissions.',
  },
  {
    key: 'carbon_reducer',
    name: 'Carbon Reducer',
    icon: '📉',
    description: 'Achieved at least 10% normalized carbon reduction against baseline.',
  },
  {
    key: 'renewable_champion',
    name: 'Renewable Champion',
    icon: '☀️',
    description: 'Achieved >= 40% renewable electricity adoption.',
  },
  {
    key: 'energy_efficiency_leader',
    name: 'Energy Efficiency Leader',
    icon: '⚡',
    description: 'Achieved top-tier normalized energy efficiency (>= 70 score) with complete electricity data.',
  },
  {
    key: 'most_improved_organization',
    name: 'Most Improved Organization',
    icon: '🚀',
    description: 'Achieved >= 15% period-over-period normalized emissions improvement.',
  },
  {
    key: 'sustainability_excellence',
    name: 'Sustainability Excellence',
    icon: '🏆',
    description: 'Earned composite TraCO2 score >= 75 with verified data completeness.',
  },
];

const LEADERBOARD_CATEGORIES = [
  'best_carbon_reduction',
  'best_energy_efficiency',
  'highest_renewable_adoption',
  'best_waste_management',
  'most_improved',
  'industry_top_performers',
  'monthly_champions',
  'annual_champions',
];

function round2(n) {
  return parseFloat((Number(n) || 0).toFixed(2));
}

function parseEmployeesCount(val) {
  if (!val) return null;
  if (typeof val === 'number') return val > 0 ? val : null;
  const s = String(val).trim();
  const rangeMatch = s.match(/^(\d+)\s*-\s*(\d+)$/);
  if (rangeMatch) {
    return (Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2;
  }
  const numMatch = s.match(/(\d+)/);
  return numMatch ? Number(numMatch[1]) : null;
}

function parseCertifications(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch (_) {
    return String(raw).trim() ? [String(raw).trim()] : [];
  }
}

function determineVerificationTier(records, sustainabilityProfile, org) {
  const certs = parseCertifications(sustainabilityProfile?.environmental_certifications);
  if (org?.independently_verified === true || org?.independently_verified === 1 || certs.length > 0) {
    return 'independently_verified';
  }
  const hasIot = records.some((r) => r.source === 'iot' || r.source === 'hardware');
  if (hasIot) {
    return 'iot_verified';
  }
  return 'self_reported';
}

function evaluateDVerdexBadges(metrics) {
  const earned = [];
  if (metrics.data_completeness_pct >= 50 && metrics.record_count >= 2) {
    earned.push('green_pioneer');
  }
  if (metrics.reduction_pct_vs_baseline !== null && metrics.reduction_pct_vs_baseline >= 10 && metrics.meets_completeness_threshold) {
    earned.push('carbon_reducer');
  }
  if (metrics.renewable_adoption_pct >= 40 && metrics.meets_completeness_threshold) {
    earned.push('renewable_champion');
  }
  if (metrics.energy_efficiency_score >= 70 && metrics.meets_completeness_threshold) {
    earned.push('energy_efficiency_leader');
  }
  if (metrics.improvement_pct !== null && metrics.improvement_pct >= 15 && metrics.meets_completeness_threshold) {
    earned.push('most_improved_organization');
  }
  if (metrics.composite_score >= 75 && metrics.meets_completeness_threshold) {
    earned.push('sustainability_excellence');
  }
  return earned;
}

/**
 * Computes normalized, fairness-aware leaderboard metrics for all organizations.
 * Never ranks on absolute emissions alone.
 */
async function computeAllOrganizationScores(period = 'monthly', database = defaultDb) {
  const days = period === 'yearly' ? 365 : 30;
  const currentStart = daysAgoDateStr(days);
  const currentEnd = new Date().toISOString().slice(0, 10);
  const prevStart = daysAgoDateStr(days * 2);
  const prevEnd = daysAgoDateStr(days + 1);

  const [
    orgs,
    opDetailsList,
    susProfiles,
    allRecords,
    allGoals,
    allProjects,
  ] = await Promise.all([
    database.getAll('organizations'),
    database.getAll('operational_details'),
    database.getAll('sustainability_profiles'),
    database.getAll('emission_records'),
    database.getAll('carbon_goals'),
    database.getAll('sustainability_projects'),
  ]);

  const opByOrg = new Map(opDetailsList.map((o) => [database.normalizeId(o.org_id), o]));
  const spByOrg = new Map(susProfiles.map((s) => [database.normalizeId(s.org_id), s]));
  const goalByUser = new Map(allGoals.map((g) => [database.normalizeId(g.user_id), g]));

  const recordsByUser = new Map();
  for (const r of allRecords) {
    const uid = database.normalizeId(r.user_id);
    if (!recordsByUser.has(uid)) recordsByUser.set(uid, []);
    recordsByUser.get(uid).push(r);
  }

  const projectsByUser = new Map();
  for (const p of allProjects) {
    const uid = database.normalizeId(p.user_id);
    if (!projectsByUser.has(uid)) projectsByUser.set(uid, []);
    projectsByUser.get(uid).push(p);
  }

  const entries = [];
  for (const org of orgs) {
    const uid = database.normalizeId(org.user_id);
    const orgId = database.normalizeId(org.id);
    const op = opByOrg.get(orgId) || {};
    const sp = spByOrg.get(orgId) || {};
    const goal = goalByUser.get(uid) || {};
    const userRecords = recordsByUser.get(uid) || [];
    const userProjects = projectsByUser.get(uid) || [];

    const periodRecords = userRecords.filter((r) => isDateBetween(r.recorded_at, currentStart, currentEnd));
    const prevRecords = userRecords.filter((r) => isDateBetween(r.recorded_at, prevStart, prevEnd));

    const periodCo2e = periodRecords.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
    const prevCo2e = prevRecords.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);

    // Operational normalizers
    const employees = parseEmployeesCount(op.number_of_employees);
    const monthlyProdQty = Number(op.monthly_production_qty || 0) || null;
    const periodProdQty = monthlyProdQty ? (period === 'yearly' ? monthlyProdQty * 12 : monthlyProdQty) : null;

    const emissionsPerEmployee = employees && periodCo2e > 0 ? round2(periodCo2e / employees) : null;
    const emissionsPerProductionUnit = periodProdQty && periodCo2e > 0 ? round2(periodCo2e / periodProdQty) : null;

    // Baseline comparison
    const baselineYear = goal.baseline_year ?? sp.baseline_year ?? null;
    let baselineCo2e = null;
    if (baselineYear) {
      const yearPrefix = String(baselineYear);
      const baseRecs = userRecords.filter((r) => toDateStr(r.recorded_at).startsWith(yearPrefix));
      if (baseRecs.length > 0) {
        const annualBase = baseRecs.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
        baselineCo2e = period === 'yearly' ? annualBase : annualBase / 12;
      }
    }
    if (baselineCo2e === null && prevCo2e > 0) {
      baselineCo2e = prevCo2e;
    }

    // Include completed project verified reductions if baseline exists
    const completedProjectSavings = userProjects
      .filter((p) => p.status === 'completed')
      .reduce((s, p) => s + Number(p.actual_reduction_kg || 0), 0);

    let reductionPctVsBaseline = null;
    if (baselineCo2e && baselineCo2e > 0 && (periodCo2e > 0 || completedProjectSavings > 0)) {
      const effectiveCurrent = Math.max(0, periodCo2e);
      reductionPctVsBaseline = round2(((baselineCo2e - effectiveCurrent) / baselineCo2e) * 100);
    }

    // Period-over-period improvement %
    const improvementPct = prevCo2e > 0 && periodCo2e > 0
      ? round2(((prevCo2e - periodCo2e) / prevCo2e) * 100)
      : reductionPctVsBaseline;

    // Electricity & Renewable adoption
    const elecRecs = periodRecords.filter((r) => r.category === 'electricity' || r.category === 'renewable_electricity');
    let totalElecKwh = 0;
    let renElecKwh = 0;
    let elecCo2e = 0;
    for (const r of elecRecs) {
      const kwh = Number(r.value || 0);
      totalElecKwh += kwh;
      elecCo2e += Number(r.co2e_kg || 0);
      if (r.category === 'renewable_electricity' || RENEWABLE_SUBCATS.has(r.sub_category)) {
        renElecKwh += kwh;
      }
    }
    const renewableAdoptionPct = totalElecKwh > 0 ? round2((renElecKwh / totalElecKwh) * 100) : 0;

    // Energy efficiency score (0-100) based on normalized electricity intensity & low grid intensity
    let energyEfficiencyScore = 0;
    if (totalElecKwh > 0) {
      const avgElecIntensity = elecCo2e / totalElecKwh; // kg CO2e/kWh (0.0 to ~0.85)
      const gridCleanliness = Math.max(0, Math.min(100, (1 - avgElecIntensity / 0.85) * 60));
      let normalizedUseScore = 25;
      if (periodProdQty) {
        const kwhPerUnit = totalElecKwh / periodProdQty;
        normalizedUseScore = Math.max(0, Math.min(40, 40 - kwhPerUnit * 2));
      } else if (employees) {
        const kwhPerEmp = totalElecKwh / employees;
        normalizedUseScore = Math.max(0, Math.min(40, 40 - kwhPerEmp / 25));
      }
      energyEfficiencyScore = round2(Math.min(100, gridCleanliness + normalizedUseScore));
    }

    // Waste management score (diversion rate %)
    const wasteRecs = periodRecords.filter((r) => r.category === 'waste');
    let totalWasteKg = 0;
    let divertedWasteKg = 0;
    for (const r of wasteRecs) {
      const kg = Number(r.value || 0);
      totalWasteKg += kg;
      if (r.sub_category === 'organic' || r.sub_category === 'recyclable') {
        divertedWasteKg += kg;
      }
    }
    const wasteManagementScore = totalWasteKg > 0 ? round2((divertedWasteKg / totalWasteKg) * 100) : 0;

    // Data completeness & verification tier
    const coreCatsPresent = new Set(
      periodRecords.map((r) => (['transport', 'vehicle', 'fuel'].includes(r.category) ? 'fuel_transport' : r.category))
    );
    const catCompleteness = Math.min(4, coreCatsPresent.size) / 4; // up to 4 core areas
    const hasNormalizer = Boolean(employees || periodProdQty);
    const dataCompletenessPct = round2((catCompleteness * 80) + (hasNormalizer ? 20 : 0));
    const meetsCompletenessThreshold = periodRecords.length >= 2 && dataCompletenessPct >= 40;

    const verificationTier = determineVerificationTier(periodRecords, sp, org);
    const verificationBonus = verificationTier === 'independently_verified' ? 10 : verificationTier === 'iot_verified' ? 5 : 0;

    // Composite D-Verdex score (normalized, never absolute emissions!)
    const redComponent = reductionPctVsBaseline !== null ? Math.max(0, Math.min(35, reductionPctVsBaseline * 1.2)) : 0;
    const renComponent = Math.min(25, renewableAdoptionPct * 0.25);
    const effComponent = Math.min(20, energyEfficiencyScore * 0.20);
    const wasteComponent = Math.min(10, wasteManagementScore * 0.10);
    const compositeScore = meetsCompletenessThreshold
      ? round2(Math.min(100, redComponent + renComponent + effComponent + wasteComponent + verificationBonus))
      : 0;

    const entry = {
      org_id: org.id,
      user_id: uid,
      organization_name: org.name,
      industry_sector: org.industry_sector || 'General',
      country: org.country || null,
      period,
      record_count: periodRecords.length,
      verification_tier: verificationTier,
      data_completeness_pct: dataCompletenessPct,
      meets_completeness_threshold: meetsCompletenessThreshold,
      normalized_metrics: {
        emissions_per_production_unit: emissionsPerProductionUnit,
        production_unit: op.production_unit || null,
        emissions_per_employee: emissionsPerEmployee,
        reduction_pct_vs_baseline: reductionPctVsBaseline,
        improvement_pct: improvementPct,
        energy_efficiency_score: energyEfficiencyScore,
        renewable_adoption_pct: renewableAdoptionPct,
        waste_management_score: wasteManagementScore,
      },
      composite_score: compositeScore,
      badges_earned: [],
    };
    entry.badges_earned = evaluateDVerdexBadges({
      data_completeness_pct: dataCompletenessPct,
      record_count: periodRecords.length,
      meets_completeness_threshold: meetsCompletenessThreshold,
      reduction_pct_vs_baseline: reductionPctVsBaseline,
      renewable_adoption_pct: renewableAdoptionPct,
      energy_efficiency_score: energyEfficiencyScore,
      improvement_pct: improvementPct,
      composite_score: compositeScore,
    });

    entries.push(entry);
  }

  return entries;
}

function sortByCategory(entries, category) {
  const copy = [...entries];
  const scoreFor = (e) => {
    const m = e.normalized_metrics;
    switch (category) {
      case 'best_carbon_reduction':
        return m.reduction_pct_vs_baseline ?? -999;
      case 'best_energy_efficiency':
        return m.energy_efficiency_score ?? 0;
      case 'highest_renewable_adoption':
        return m.renewable_adoption_pct ?? 0;
      case 'best_waste_management':
        return m.waste_management_score ?? 0;
      case 'most_improved':
        return m.improvement_pct ?? -999;
      case 'industry_top_performers':
      case 'monthly_champions':
      case 'annual_champions':
      default:
        return e.composite_score ?? 0;
    }
  };

  copy.sort((a, b) => {
    // Eligible organizations with sufficient data completeness always rank above incomplete ones
    if (a.meets_completeness_threshold !== b.meets_completeness_threshold) {
      return a.meets_completeness_threshold ? -1 : 1;
    }
    const diff = scoreFor(b) - scoreFor(a);
    if (diff !== 0) return diff;
    // Tie-breaker: higher verification tier, then higher completeness
    const tierRank = { independently_verified: 3, iot_verified: 2, self_reported: 1 };
    const tDiff = (tierRank[b.verification_tier] || 0) - (tierRank[a.verification_tier] || 0);
    if (tDiff !== 0) return tDiff;
    return (b.data_completeness_pct || 0) - (a.data_completeness_pct || 0);
  });

  return copy.map((e, idx) => ({
    rank: idx + 1,
    ...e,
    category_score: round2(scoreFor(e)),
  }));
}

async function getLeaderboard(options = {}, database = defaultDb) {
  const period = options.period === 'yearly' ? 'yearly' : 'monthly';
  const category = LEADERBOARD_CATEGORIES.includes(options.category)
    ? options.category
    : period === 'yearly'
      ? 'annual_champions'
      : 'monthly_champions';

  let entries = await computeAllOrganizationScores(period, database);

  if (options.industry) {
    const ind = String(options.industry).trim().toLowerCase();
    entries = entries.filter((e) => String(e.industry_sector || '').toLowerCase() === ind);
  }
  if (options.verification_tier) {
    entries = entries.filter((e) => e.verification_tier === options.verification_tier);
  }

  const ranked = sortByCategory(entries, category);
  const industries = Array.from(new Set(entries.map((e) => e.industry_sector).filter(Boolean))).sort();

  const currentUserId = options.userId ? database.normalizeId(options.userId) : null;
  const myEntry = currentUserId !== null ? ranked.find((r) => r.user_id === currentUserId) || null : null;

  return {
    period,
    category,
    categories: LEADERBOARD_CATEGORIES,
    industries,
    total_organizations: ranked.length,
    leaderboard: ranked,
    my_organization: myEntry,
  };
}

/**
 * Authorized backend-only process to persist computed leaderboard scores & D-Verdex badges.
 */
async function recomputeAndPersistLeaderboard(database = defaultDb) {
  const now = nowIso();
  const [monthly, yearly] = await Promise.all([
    computeAllOrganizationScores('monthly', database),
    computeAllOrganizationScores('yearly', database),
  ]);

  for (const entry of monthly) {
    await database.setByKey('leaderboard_scores', `monthly_${entry.org_id}`, {
      ...entry,
      updated_at: now,
    });
    await database.setByKey('dverdex_org_badges', entry.org_id, {
      org_id: entry.org_id,
      user_id: entry.user_id,
      badges: entry.badges_earned,
      updated_at: now,
    });
  }

  for (const entry of yearly) {
    await database.setByKey('leaderboard_scores', `yearly_${entry.org_id}`, {
      ...entry,
      updated_at: now,
    });
  }

  return {
    recomputed_at: now,
    monthly_count: monthly.length,
    yearly_count: yearly.length,
  };
}

async function getOrganizationDVerdexBadges(userId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const monthly = await computeAllOrganizationScores('monthly', database);
  const mine = monthly.find((e) => e.user_id === uid);
  const earnedSet = new Set(mine?.badges_earned || []);

  return DVERDEX_BADGES.map((b) => ({
    ...b,
    earned: earnedSet.has(b.key),
  }));
}

module.exports = {
  DVERDEX_BADGES,
  LEADERBOARD_CATEGORIES,
  computeAllOrganizationScores,
  getLeaderboard,
  recomputeAndPersistLeaderboard,
  getOrganizationDVerdexBadges,
};
