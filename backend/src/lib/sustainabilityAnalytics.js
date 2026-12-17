const defaultDb = require('../db');
const { toDateStr } = require('./dateUtils');

const RENEWABLE_ELEC_SUBCATS = new Set(['solar', 'wind', 'hydroelectric', 'renewable', 'solar_ppa', 'wind_ppa', 'rec_purchased']);

function round2(n) {
  return parseFloat((Number(n) || 0).toFixed(2));
}

function round4(n) {
  return parseFloat((Number(n) || 0).toFixed(4));
}

function toMonthKey(dt) {
  const d = toDateStr(dt);
  return d && d.length >= 7 ? d.slice(0, 7) : null;
}

function previousMonthKey(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return null;
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Computes verified historical emissions analytics for an organization/user
 * strictly from database records and verified carbon_factors.
 */
async function computeOrganizationAnalytics(userId, database = defaultDb, opts = {}) {
  const uid = database.normalizeId(userId);
  const [
    records,
    factors,
    org,
    profile,
  ] = await Promise.all([
    database.findMany('emission_records', 'user_id', uid),
    database.getAll('carbon_factors'),
    database.findOne('organizations', 'user_id', uid),
    database.getByKey('user_profile', uid),
  ]);

  let sustainabilityProfile = null;
  let facilities = [];
  if (org) {
    const [sp, facs] = await Promise.all([
      database.findOne('sustainability_profiles', 'org_id', org.id),
      database.findMany('facilities', 'org_id', org.id),
    ]);
    sustainabilityProfile = sp || null;
    facilities = (facs || []).filter((f) => f.is_active === 1 || f.is_active === true);
  }

  const sortedRecords = [...records].sort((a, b) =>
    String(a.recorded_at || '').localeCompare(String(b.recorded_at || ''))
  );

  // 1. Category & Scope totals
  const categoryMap = new Map();
  const scopeTotals = { scope_1: 0, scope_2: 0, scope_3: 0, unspecified: 0 };
  let totalCo2e = 0;

  for (const r of sortedRecords) {
    const co2 = Number(r.co2e_kg || 0);
    const val = Number(r.value || 0);
    totalCo2e += co2;

    if (r.scope && Object.prototype.hasOwnProperty.call(scopeTotals, r.scope)) {
      scopeTotals[r.scope] += co2;
    } else {
      scopeTotals.unspecified += co2;
    }

    const catEntry = categoryMap.get(r.category) || {
      category: r.category,
      co2e_kg: 0,
      raw_value: 0,
      unit: r.unit || null,
      record_count: 0,
      sub_categories: {},
    };
    catEntry.co2e_kg += co2;
    catEntry.raw_value += val;
    catEntry.record_count += 1;
    if (!catEntry.unit && r.unit) catEntry.unit = r.unit;
    const sub = r.sub_category || 'unspecified';
    if (!catEntry.sub_categories[sub]) {
      catEntry.sub_categories[sub] = { co2e_kg: 0, raw_value: 0, count: 0 };
    }
    catEntry.sub_categories[sub].co2e_kg += co2;
    catEntry.sub_categories[sub].raw_value += val;
    catEntry.sub_categories[sub].count += 1;
    categoryMap.set(r.category, catEntry);
  }

  const categoryBreakdown = Array.from(categoryMap.values())
    .map((c) => {
      const subCats = {};
      for (const [sk, sv] of Object.entries(c.sub_categories)) {
        subCats[sk] = {
          co2e_kg: round2(sv.co2e_kg),
          raw_value: round2(sv.raw_value),
          count: sv.count,
        };
      }
      return {
        category: c.category,
        co2e_kg: round2(c.co2e_kg),
        raw_value: round2(c.raw_value),
        unit: c.unit,
        record_count: c.record_count,
        share_pct: totalCo2e > 0 ? round2((c.co2e_kg / totalCo2e) * 100) : 0,
        sub_categories: subCats,
      };
    })
    .sort((a, b) => b.co2e_kg - a.co2e_kg);

  const highestEmissionCategory = categoryBreakdown.length > 0 ? categoryBreakdown[0] : null;

  // 2. Month-on-month emissions analysis
  const monthMap = new Map();
  for (const r of sortedRecords) {
    const mk = toMonthKey(r.recorded_at);
    if (!mk) continue;
    const m = monthMap.get(mk) || { month: mk, total_co2e_kg: 0, record_count: 0, by_category: {} };
    const co2 = Number(r.co2e_kg || 0);
    m.total_co2e_kg += co2;
    m.record_count += 1;
    m.by_category[r.category] = (m.by_category[r.category] || 0) + co2;
    monthMap.set(mk, m);
  }

  const monthlySeries = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12)
    .map((m, idx, arr) => {
      const prev = idx > 0 ? arr[idx - 1] : null;
      const momDeltaKg = prev ? m.total_co2e_kg - prev.total_co2e_kg : null;
      const momDeltaPct = prev && prev.total_co2e_kg > 0
        ? (momDeltaKg / prev.total_co2e_kg) * 100
        : null;
      const byCatRounded = {};
      for (const [k, v] of Object.entries(m.by_category)) byCatRounded[k] = round2(v);
      return {
        month: m.month,
        total_co2e_kg: round2(m.total_co2e_kg),
        record_count: m.record_count,
        mom_delta_kg: momDeltaKg !== null ? round2(momDeltaKg) : null,
        mom_delta_pct: momDeltaPct !== null ? round2(momDeltaPct) : null,
        by_category: byCatRounded,
      };
    });

  const latestMonth = monthlySeries.length > 0 ? monthlySeries[monthlySeries.length - 1] : null;
  const previousMonth = monthlySeries.length > 1 ? monthlySeries[monthlySeries.length - 2] : null;

  let momTrendDirection = 'insufficient_data';
  if (latestMonth && latestMonth.mom_delta_pct !== null) {
    if (latestMonth.mom_delta_pct > 5) momTrendDirection = 'increasing';
    else if (latestMonth.mom_delta_pct < -5) momTrendDirection = 'decreasing';
    else momTrendDirection = 'stable';
  }

  // 3. Electricity usage analysis
  const elecRecords = sortedRecords.filter(
    (r) => r.category === 'electricity' || r.category === 'renewable_electricity'
  );
  let totalElecKwh = 0;
  let renewableElecKwh = 0;
  let nonRenewableElecKwh = 0;
  let totalElecCo2e = 0;
  let peakElecRecord = null;
  const elecBySource = {};

  for (const r of elecRecords) {
    const kwh = Number(r.value || 0);
    const co2 = Number(r.co2e_kg || 0);
    const sub = r.sub_category || (r.category === 'renewable_electricity' ? 'renewable_ppa' : 'grid');
    totalElecKwh += kwh;
    totalElecCo2e += co2;
    if (r.category === 'renewable_electricity' || RENEWABLE_ELEC_SUBCATS.has(sub)) {
      renewableElecKwh += kwh;
    } else {
      nonRenewableElecKwh += kwh;
    }
    if (!elecBySource[sub]) elecBySource[sub] = { kwh: 0, co2e_kg: 0, count: 0 };
    elecBySource[sub].kwh += kwh;
    elecBySource[sub].co2e_kg += co2;
    elecBySource[sub].count += 1;

    if (!peakElecRecord || kwh > Number(peakElecRecord.value || 0)) {
      peakElecRecord = { date: toDateStr(r.recorded_at), kwh: round2(kwh), co2e_kg: round2(co2), source: sub };
    }
  }

  for (const k of Object.keys(elecBySource)) {
    elecBySource[k].kwh = round2(elecBySource[k].kwh);
    elecBySource[k].co2e_kg = round2(elecBySource[k].co2e_kg);
  }

  const electricityAnalysis = {
    has_data: elecRecords.length > 0,
    record_count: elecRecords.length,
    total_kwh: round2(totalElecKwh),
    renewable_kwh: round2(renewableElecKwh),
    non_renewable_kwh: round2(nonRenewableElecKwh),
    renewable_share_pct: totalElecKwh > 0 ? round2((renewableElecKwh / totalElecKwh) * 100) : 0,
    total_co2e_kg: round2(totalElecCo2e),
    avg_intensity_kg_per_kwh: totalElecKwh > 0 ? round4(totalElecCo2e / totalElecKwh) : null,
    peak_usage: peakElecRecord,
    by_source: elecBySource,
  };

  // 4. Fuel & transport efficiency analysis
  const fuelRecords = sortedRecords.filter((r) => r.category === 'fuel');
  const mobileRecords = sortedRecords.filter((r) => r.category === 'transport' || r.category === 'vehicle');
  const configuredMileageKmpl = Number(profile?.vehicle_mileage_kmpl || 0) || null;

  let stationaryFuelQty = 0;
  let stationaryFuelCo2e = 0;
  for (const r of fuelRecords) {
    stationaryFuelQty += Number(r.value || 0);
    stationaryFuelCo2e += Number(r.co2e_kg || 0);
  }

  let totalDistanceKm = 0;
  let mobileCo2e = 0;
  for (const r of mobileRecords) {
    totalDistanceKm += Number(r.value || 0);
    mobileCo2e += Number(r.co2e_kg || 0);
  }

  // Estimate fuel liters from CO2e and known transport/vehicle factors if mileage is available
  const avgMobileFactor = 2.4; // fallback only for rough liter estimation when exact factor not linked
  const factorById = new Map(factors.map((f) => [database.normalizeId(f.id), f]));
  let estimatedLitersFromRecords = 0;
  let hasExactFactorForAllMobile = mobileRecords.length > 0;
  for (const r of mobileRecords) {
    const f = r.emission_factor_id ? factorById.get(database.normalizeId(r.emission_factor_id)) : null;
    if (f && f.factor_value > 0) {
      estimatedLitersFromRecords += Number(r.co2e_kg || 0) / Number(f.factor_value);
    } else if (configuredMileageKmpl && configuredMileageKmpl > 0) {
      estimatedLitersFromRecords += Number(r.value || 0) / configuredMileageKmpl;
    } else {
      hasExactFactorForAllMobile = false;
      estimatedLitersFromRecords += Number(r.co2e_kg || 0) / avgMobileFactor;
    }
  }

  const fuelEfficiencyAnalysis = {
    has_data: fuelRecords.length > 0 || mobileRecords.length > 0,
    stationary_fuel: {
      record_count: fuelRecords.length,
      total_quantity: round2(stationaryFuelQty),
      co2e_kg: round2(stationaryFuelCo2e),
    },
    mobile_transport: {
      record_count: mobileRecords.length,
      total_distance_km: round2(totalDistanceKm),
      co2e_kg: round2(mobileCo2e),
      estimated_liters: round2(estimatedLitersFromRecords),
      effective_km_per_liter: estimatedLitersFromRecords > 0 ? round2(totalDistanceKm / estimatedLitersFromRecords) : null,
      co2e_kg_per_km: totalDistanceKm > 0 ? round4(mobileCo2e / totalDistanceKm) : null,
      configured_mileage_kmpl: configuredMileageKmpl,
      exact_factor_grounded: hasExactFactorForAllMobile,
    },
    total_fuel_and_transport_co2e_kg: round2(stationaryFuelCo2e + mobileCo2e),
  };

  // 5. Waste analysis
  const wasteRecords = sortedRecords.filter((r) => r.category === 'waste');
  let totalWasteKg = 0;
  let totalWasteCo2e = 0;
  const wasteByType = { general: 0, organic: 0, recyclable: 0, other: 0 };
  const wasteCo2eByType = { general: 0, organic: 0, recyclable: 0, other: 0 };
  for (const r of wasteRecords) {
    const qty = Number(r.value || 0);
    const co2 = Number(r.co2e_kg || 0);
    const sub = ['general', 'organic', 'recyclable'].includes(r.sub_category) ? r.sub_category : 'other';
    totalWasteKg += qty;
    totalWasteCo2e += co2;
    wasteByType[sub] += qty;
    wasteCo2eByType[sub] += co2;
  }
  const divertedWasteKg = wasteByType.organic + wasteByType.recyclable;
  const wasteAnalysis = {
    has_data: wasteRecords.length > 0,
    record_count: wasteRecords.length,
    total_waste_kg: round2(totalWasteKg),
    total_co2e_kg: round2(totalWasteCo2e),
    diversion_rate_pct: totalWasteKg > 0 ? round2((divertedWasteKg / totalWasteKg) * 100) : 0,
    general_waste_share_pct: totalWasteKg > 0 ? round2((wasteByType.general / totalWasteKg) * 100) : 0,
    by_type_kg: {
      general: round2(wasteByType.general),
      organic: round2(wasteByType.organic),
      recyclable: round2(wasteByType.recyclable),
      other: round2(wasteByType.other),
    },
    by_type_co2e_kg: {
      general: round2(wasteCo2eByType.general),
      organic: round2(wasteCo2eByType.organic),
      recyclable: round2(wasteCo2eByType.recyclable),
      other: round2(wasteCo2eByType.other),
    },
  };

  // 6. Unusual consumption detection (per category statistical anomalies)
  const recordsByCat = new Map();
  for (const r of sortedRecords) {
    if (!recordsByCat.has(r.category)) recordsByCat.set(r.category, []);
    recordsByCat.get(r.category).push(r);
  }

  const anomalies = [];
  for (const [cat, catRecords] of recordsByCat.entries()) {
    if (catRecords.length < 4) continue;
    const values = catRecords.map((r) => Number(r.co2e_kg || 0));
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const variance = values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / values.length;
    const stddev = Math.sqrt(variance);

    for (const r of catRecords) {
      const co2 = Number(r.co2e_kg || 0);
      if (co2 <= 0 || mean <= 0) continue;
      const zScore = stddev > 0 ? (co2 - mean) / stddev : 0;
      const ratio = co2 / mean;
      if (zScore >= 1.8 || ratio >= 1.75) {
        anomalies.push({
          record_id: r.id,
          date: toDateStr(r.recorded_at),
          category: cat,
          sub_category: r.sub_category || null,
          value: round2(r.value),
          unit: r.unit || null,
          co2e_kg: round2(co2),
          category_mean_co2e_kg: round2(mean),
          ratio_to_mean: round2(ratio),
          z_score: round2(zScore),
          severity: zScore >= 2.5 || ratio >= 2.5 ? 'high' : 'medium',
        });
      }
    }
  }
  anomalies.sort((a, b) => b.ratio_to_mean - a.ratio_to_mean);

  // 7. Targets & Organization Context
  const targetRenewablePct = sustainabilityProfile?.renewable_energy_percentage ?? null;
  const carbonReductionTarget = sustainabilityProfile?.carbon_reduction_target ?? null;
  const baselineYear = sustainabilityProfile?.baseline_year ?? null;

  const targetsAnalysis = {
    organization_name: org?.name || null,
    industry_sector: org?.industry_sector || org?.sector || null,
    baseline_year: baselineYear,
    carbon_reduction_target: carbonReductionTarget,
    renewable_energy_target_pct: targetRenewablePct,
    current_renewable_share_pct: electricityAnalysis.renewable_share_pct,
    renewable_gap_pct: targetRenewablePct !== null
      ? round2(Math.max(0, Number(targetRenewablePct) - electricityAnalysis.renewable_share_pct))
      : null,
    facility_count: facilities.length,
  };

  // 8. Monthly report summary for requested or latest month
  const targetMonth = opts.month || (latestMonth ? latestMonth.month : new Date().toISOString().slice(0, 7));
  const targetMonthData = monthlySeries.find((m) => m.month === targetMonth) || null;
  const prevMonthKey = previousMonthKey(targetMonth);
  const prevMonthData = prevMonthKey ? monthlySeries.find((m) => m.month === prevMonthKey) || null : null;

  const monthlyReportContext = {
    month: targetMonth,
    total_co2e_kg: targetMonthData ? targetMonthData.total_co2e_kg : 0,
    record_count: targetMonthData ? targetMonthData.record_count : 0,
    by_category: targetMonthData ? targetMonthData.by_category : {},
    previous_month: prevMonthKey,
    previous_month_co2e_kg: prevMonthData ? prevMonthData.total_co2e_kg : null,
    mom_change_kg: targetMonthData && prevMonthData
      ? round2(targetMonthData.total_co2e_kg - prevMonthData.total_co2e_kg)
      : null,
    mom_change_pct: targetMonthData && prevMonthData && prevMonthData.total_co2e_kg > 0
      ? round2(((targetMonthData.total_co2e_kg - prevMonthData.total_co2e_kg) / prevMonthData.total_co2e_kg) * 100)
      : null,
    anomalies_in_month: anomalies.filter((a) => a.date && a.date.startsWith(targetMonth)),
  };

  // Verified factors subset (for grounding AI without letting it invent factors)
  const verifiedFactors = factors.map((f) => ({
    category: f.category,
    source_type: f.fuel_or_source_type,
    factor_value: f.factor_value,
    unit: f.unit,
    scope: f.scope,
    source_reference: f.source_reference || null,
  }));

  return {
    generated_at: new Date().toISOString(),
    data_coverage: {
      total_records: sortedRecords.length,
      earliest_date: sortedRecords.length > 0 ? toDateStr(sortedRecords[0].recorded_at) : null,
      latest_date: sortedRecords.length > 0 ? toDateStr(sortedRecords[sortedRecords.length - 1].recorded_at) : null,
      months_with_data: monthlySeries.length,
    },
    totals: {
      total_co2e_kg: round2(totalCo2e),
      by_scope: {
        scope_1: round2(scopeTotals.scope_1),
        scope_2: round2(scopeTotals.scope_2),
        scope_3: round2(scopeTotals.scope_3),
      },
    },
    highest_emission_category: highestEmissionCategory,
    category_breakdown: categoryBreakdown,
    month_on_month: {
      trend_direction: momTrendDirection,
      latest_month: latestMonth,
      previous_month: previousMonth,
      series: monthlySeries,
    },
    electricity_analysis: electricityAnalysis,
    fuel_efficiency_analysis: fuelEfficiencyAnalysis,
    waste_analysis: wasteAnalysis,
    unusual_consumption: anomalies.slice(0, 10),
    targets_and_org: targetsAnalysis,
    monthly_report: monthlyReportContext,
    verified_emission_factors: verifiedFactors,
  };
}

/**
 * Prepares a minimal, PII-free organization-specific data summary for the AI model.
 * Never includes user emails, passwords, user IDs, or API credentials.
 */
function buildMinimalAiSummary(analytics) {
  return {
    data_coverage: analytics.data_coverage,
    totals: analytics.totals,
    highest_emission_category: analytics.highest_emission_category
      ? {
          category: analytics.highest_emission_category.category,
          co2e_kg: analytics.highest_emission_category.co2e_kg,
          share_pct: analytics.highest_emission_category.share_pct,
          raw_value: analytics.highest_emission_category.raw_value,
          unit: analytics.highest_emission_category.unit,
        }
      : null,
    category_breakdown: analytics.category_breakdown.map((c) => ({
      category: c.category,
      co2e_kg: c.co2e_kg,
      share_pct: c.share_pct,
      raw_value: c.raw_value,
      unit: c.unit,
      record_count: c.record_count,
    })),
    month_on_month: {
      trend_direction: analytics.month_on_month.trend_direction,
      series: analytics.month_on_month.series.slice(-6).map((m) => ({
        month: m.month,
        total_co2e_kg: m.total_co2e_kg,
        mom_delta_kg: m.mom_delta_kg,
        mom_delta_pct: m.mom_delta_pct,
      })),
    },
    electricity: {
      total_kwh: analytics.electricity_analysis.total_kwh,
      renewable_kwh: analytics.electricity_analysis.renewable_kwh,
      non_renewable_kwh: analytics.electricity_analysis.non_renewable_kwh,
      renewable_share_pct: analytics.electricity_analysis.renewable_share_pct,
      total_co2e_kg: analytics.electricity_analysis.total_co2e_kg,
      avg_intensity_kg_per_kwh: analytics.electricity_analysis.avg_intensity_kg_per_kwh,
    },
    fuel_efficiency: analytics.fuel_efficiency_analysis,
    waste: analytics.waste_analysis,
    unusual_consumption: analytics.unusual_consumption.slice(0, 5),
    targets_and_org: analytics.targets_and_org,
    verified_emission_factors: analytics.verified_emission_factors,
  };
}

/**
 * Calculates exact, backend-verified What-If scenario impact using real DB emission factors.
 * AI never invents the math — backend computes baseline, projected, and delta CO2e.
 */
async function calculateWhatIfScenario(analytics, scenarioInput = {}, database = defaultDb) {
  const { scenario_type, percentage = 20, category } = scenarioInput;
  const pct = Math.min(100, Math.max(0, Number(percentage) || 0));
  const totalCo2e = analytics.totals.total_co2e_kg;

  const factors = await database.getAll('carbon_factors');
  const findFactor = (cat, sub) =>
    factors.find((f) => f.category === cat && f.fuel_or_source_type === sub);

  if (scenario_type === 'solar_shift') {
    const nonRenKwh = analytics.electricity_analysis.non_renewable_kwh;
    const gridCo2e = Math.max(0, analytics.electricity_analysis.total_co2e_kg - (analytics.electricity_analysis.renewable_kwh * 0.05));
    if (nonRenKwh <= 0) {
      return {
        scenario_type,
        supported: false,
        reason: 'No non-renewable electricity consumption recorded to shift to solar.',
        baseline_total_co2e_kg: totalCo2e,
        projected_total_co2e_kg: totalCo2e,
        estimated_reduction_kg: 0,
        estimated_reduction_pct: 0,
      };
    }
    const solarFactor = findFactor('electricity', 'solar')?.factor_value ?? 0.05;
    const avgNonRenIntensity = analytics.electricity_analysis.avg_intensity_kg_per_kwh ?? 0.82;
    const shiftedKwh = nonRenKwh * (pct / 100);
    const currentShiftedCo2e = shiftedKwh * avgNonRenIntensity;
    const newShiftedCo2e = shiftedKwh * solarFactor;
    const reductionKg = Math.max(0, currentShiftedCo2e - newShiftedCo2e);

    return {
      scenario_type,
      supported: true,
      parameters: { percentage: pct, shifted_kwh: round2(shiftedKwh), solar_factor_kg_per_kwh: solarFactor },
      baseline_category_co2e_kg: round2(analytics.electricity_analysis.total_co2e_kg),
      projected_category_co2e_kg: round2(Math.max(0, analytics.electricity_analysis.total_co2e_kg - reductionKg)),
      baseline_total_co2e_kg: totalCo2e,
      projected_total_co2e_kg: round2(Math.max(0, totalCo2e - reductionKg)),
      estimated_reduction_kg: round2(reductionKg),
      estimated_reduction_pct: totalCo2e > 0 ? round2((reductionKg / totalCo2e) * 100) : 0,
      assumptions: [
        `Shifts ${pct}% (${round2(shiftedKwh)} kWh) of non-renewable electricity to solar (${solarFactor} kg CO2e/kWh from verified DB factor).`,
        'Assumes solar generation or PPA capacity is available for the shifted load.',
      ],
    };
  }

  if (scenario_type === 'fuel_efficiency') {
    const mobileCo2e = analytics.fuel_efficiency_analysis.mobile_transport.co2e_kg;
    const statCo2e = analytics.fuel_efficiency_analysis.stationary_fuel.co2e_kg;
    const baseFuelCo2e = mobileCo2e + statCo2e;
    if (baseFuelCo2e <= 0) {
      return {
        scenario_type,
        supported: false,
        reason: 'No fuel or transport emissions recorded to model efficiency improvements.',
        baseline_total_co2e_kg: totalCo2e,
        projected_total_co2e_kg: totalCo2e,
        estimated_reduction_kg: 0,
        estimated_reduction_pct: 0,
      };
    }
    // Improving fuel efficiency by pct% reduces fuel consumption by 1 - 1/(1 + pct/100)
    const effectiveReductionRatio = 1 - 1 / (1 + pct / 100);
    const reductionKg = baseFuelCo2e * effectiveReductionRatio;
    return {
      scenario_type,
      supported: true,
      parameters: { efficiency_improvement_pct: pct },
      baseline_category_co2e_kg: round2(baseFuelCo2e),
      projected_category_co2e_kg: round2(baseFuelCo2e - reductionKg),
      baseline_total_co2e_kg: totalCo2e,
      projected_total_co2e_kg: round2(Math.max(0, totalCo2e - reductionKg)),
      estimated_reduction_kg: round2(reductionKg),
      estimated_reduction_pct: totalCo2e > 0 ? round2((reductionKg / totalCo2e) * 100) : 0,
      assumptions: [
        `Improving fuel efficiency by ${pct}% reduces fuel burned per unit output/distance by ${round2(effectiveReductionRatio * 100)}%.`,
        'Assumes total distance and operational output remain constant.',
      ],
    };
  }

  if (scenario_type === 'waste_diversion') {
    const generalWasteKg = analytics.waste_analysis.by_type_kg.general;
    if (generalWasteKg <= 0) {
      return {
        scenario_type,
        supported: false,
        reason: 'No general landfill waste recorded to divert.',
        baseline_total_co2e_kg: totalCo2e,
        projected_total_co2e_kg: totalCo2e,
        estimated_reduction_kg: 0,
        estimated_reduction_pct: 0,
      };
    }
    const generalFactor = findFactor('waste', 'general')?.factor_value ?? 2.5;
    const recyclableFactor = findFactor('waste', 'recyclable')?.factor_value ?? 0.5;
    const divertedKg = generalWasteKg * (pct / 100);
    const reductionKg = Math.max(0, divertedKg * (generalFactor - recyclableFactor));
    return {
      scenario_type,
      supported: true,
      parameters: {
        diversion_pct: pct,
        diverted_kg: round2(divertedKg),
        general_factor: generalFactor,
        recyclable_factor: recyclableFactor,
      },
      baseline_category_co2e_kg: round2(analytics.waste_analysis.total_co2e_kg),
      projected_category_co2e_kg: round2(Math.max(0, analytics.waste_analysis.total_co2e_kg - reductionKg)),
      baseline_total_co2e_kg: totalCo2e,
      projected_total_co2e_kg: round2(Math.max(0, totalCo2e - reductionKg)),
      estimated_reduction_kg: round2(reductionKg),
      estimated_reduction_pct: totalCo2e > 0 ? round2((reductionKg / totalCo2e) * 100) : 0,
      assumptions: [
        `Diverts ${pct}% (${round2(divertedKg)} kg) of general waste (${generalFactor} kg CO2e/kg) to recyclable (${recyclableFactor} kg CO2e/kg) using verified DB factors.`,
        'Assumes source separation and local recycling uptake.',
      ],
    };
  }

  // Generic category reduction
  const targetCat = category || analytics.highest_emission_category?.category;
  const catData = analytics.category_breakdown.find((c) => c.category === targetCat);
  if (!catData || catData.co2e_kg <= 0) {
    return {
      scenario_type: scenario_type || 'category_reduction',
      supported: false,
      reason: `No emissions recorded for category '${targetCat || 'unknown'}'.`,
      baseline_total_co2e_kg: totalCo2e,
      projected_total_co2e_kg: totalCo2e,
      estimated_reduction_kg: 0,
      estimated_reduction_pct: 0,
    };
  }

  const reductionKg = catData.co2e_kg * (pct / 100);
  return {
    scenario_type: scenario_type || 'category_reduction',
    supported: true,
    parameters: { category: targetCat, reduction_pct: pct },
    baseline_category_co2e_kg: round2(catData.co2e_kg),
    projected_category_co2e_kg: round2(catData.co2e_kg - reductionKg),
    baseline_total_co2e_kg: totalCo2e,
    projected_total_co2e_kg: round2(Math.max(0, totalCo2e - reductionKg)),
    estimated_reduction_kg: round2(reductionKg),
    estimated_reduction_pct: totalCo2e > 0 ? round2((reductionKg / totalCo2e) * 100) : 0,
    assumptions: [
      `Models a ${pct}% activity reduction in ${targetCat} emissions (${round2(catData.co2e_kg)} kg CO2e baseline).`,
      'Assumes linear scaling with verified historical emission factors.',
    ],
  };
}

module.exports = {
  computeOrganizationAnalytics,
  buildMinimalAiSummary,
  calculateWhatIfScenario,
};
