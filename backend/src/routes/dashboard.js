const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { getRecommendations } = require('../lib/recommendations');
const { toDateStr, daysAgoDateStr, isDateBetween, isDateOnOrAfter } = require('../lib/dateUtils');

const router = express.Router();

function isValidDateStr(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10) === str;
}

function parseUtcDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function getDateRange(period, startDate, endDate, now = new Date()) {
  const hasStart = startDate !== undefined && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== '';

  if (hasStart || hasEnd || period === 'custom') {
    if (!hasStart || !hasEnd) {
      const err = new Error('Both start_date and end_date are required for a custom range');
      err.statusCode = 400;
      throw err;
    }
    if (!isValidDateStr(startDate) || !isValidDateStr(endDate)) {
      const err = new Error('Invalid date format; expected YYYY-MM-DD');
      err.statusCode = 400;
      throw err;
    }
    if (startDate > endDate) {
      const err = new Error('start_date must be on or before end_date');
      err.statusCode = 400;
      throw err;
    }
    return { start: startDate, end: endDate, label: 'custom' };
  }

  const endUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = endUtc.toISOString().slice(0, 10);
  const startUtc = new Date(endUtc);

  switch (period) {
    case 'today':
      break;
    case 'week':
      startUtc.setUTCDate(startUtc.getUTCDate() - 6);
      break;
    case 'year':
      startUtc.setUTCFullYear(startUtc.getUTCFullYear() - 1);
      startUtc.setUTCDate(startUtc.getUTCDate() + 1);
      break;
    default:
      startUtc.setUTCDate(startUtc.getUTCDate() - 29);
      break;
  }

  return { start: startUtc.toISOString().slice(0, 10), end, label: period || 'month' };
}

function prevPeriod(start, end) {
  const s = parseUtcDate(start);
  const e = parseUtcDate(end);
  const spanDays = Math.round((e - s) / 86400000);
  const pe = new Date(s.getTime() - 86400000);
  const ps = new Date(pe.getTime() - spanDays * 86400000);
  return { start: ps.toISOString().slice(0, 10), end: pe.toISOString().slice(0, 10) };
}

function prevYear(start, end) {
  const s = parseUtcDate(start);
  const e = parseUtcDate(end);
  s.setUTCFullYear(s.getUTCFullYear() - 1);
  e.setUTCFullYear(e.getUTCFullYear() - 1);
  return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
}

router.get('/', verifyToken, async (req, res) => {
  try {
    const { period = 'month', start_date, end_date, facility_id } = req.query;
    const userId = db.normalizeId(req.user.id);
    const facId = facility_id ? db.normalizeId(facility_id) : null;
    const range = getDateRange(period, start_date, end_date);
    const pRange = prevPeriod(range.start, range.end);
    const yRange = prevYear(range.start, range.end);

    const [
      userRecords,
      allRecords,
      org,
      devices,
      userBadges,
      allBadges,
    ] = await Promise.all([
      db.findMany('emission_records', 'user_id', userId),
      db.getAll('emission_records'),
      db.findOne('organizations', 'user_id', userId),
      db.findMany('devices', 'user_id', userId),
      db.findMany('user_badges', 'user_id', userId),
      db.getAll('badges'),
    ]);

    const scopedUserRecords = facId !== null
      ? userRecords.filter((r) => db.normalizeId(r.facility_id) === facId)
      : userRecords;

    const sumBetween = (s, e) => scopedUserRecords
      .filter((r) => isDateBetween(r.recorded_at, s, e))
      .reduce((acc, r) => acc + Number(r.co2e_kg || 0), 0);

    const periodRecords = scopedUserRecords.filter((r) => isDateBetween(r.recorded_at, range.start, range.end));
    const totalCo2e = parseFloat(sumBetween(range.start, range.end).toFixed(2));

    // Category breakdown
    const allCats = [
      'electricity', 'transport', 'food', 'waste', 'water',
      'fuel', 'vehicle', 'manufacturing', 'purchased_goods', 'renewable_electricity',
    ];
    const by_category = {};
    for (const c of allCats) by_category[c] = { co2e_kg: 0, raw_value: 0, unit: null, has_data: false };

    const catAgg = new Map();
    for (const r of periodRecords) {
      const prev = catAgg.get(r.category) || { co2e: 0, raw_val: 0, unit: r.unit };
      prev.co2e += Number(r.co2e_kg || 0);
      prev.raw_val += Number(r.value || 0);
      if (!prev.unit && r.unit) prev.unit = r.unit;
      catAgg.set(r.category, prev);
    }
    for (const [cat, agg] of catAgg.entries()) {
      by_category[cat] = {
        co2e_kg: parseFloat(agg.co2e.toFixed(2)),
        raw_value: parseFloat(agg.raw_val.toFixed(2)),
        unit: agg.unit || null,
        has_data: true,
      };
    }

    // Scope breakdown
    const by_scope = { scope_1: 0, scope_2: 0, scope_3: 0 };
    for (const r of periodRecords) {
      if (r.scope) {
        by_scope[r.scope] = parseFloat(((by_scope[r.scope] || 0) + Number(r.co2e_kg || 0)).toFixed(2));
      }
    }

    // Monthly & Annual
    const cutoff30 = daysAgoDateStr(30);
    const cutoff365 = daysAgoDateStr(365);
    const monthlyCo2e = parseFloat(
      scopedUserRecords
        .filter((r) => isDateOnOrAfter(r.recorded_at, cutoff30))
        .reduce((s, r) => s + Number(r.co2e_kg || 0), 0)
        .toFixed(2)
    );
    const annualCo2e = parseFloat(
      scopedUserRecords
        .filter((r) => isDateOnOrAfter(r.recorded_at, cutoff365))
        .reduce((s, r) => s + Number(r.co2e_kg || 0), 0)
        .toFixed(2)
    );

    // Previous period & year comparisons
    const prevTotal = parseFloat(sumBetween(pRange.start, pRange.end).toFixed(2));
    const prevYearTotal = parseFloat(sumBetween(yRange.start, yRange.end).toFixed(2));
    const periodChange = prevTotal > 0 ? parseFloat(((totalCo2e - prevTotal) / prevTotal * 100).toFixed(1)) : null;
    const yearChange = prevYearTotal > 0 ? parseFloat(((totalCo2e - prevYearTotal) / prevYearTotal * 100).toFixed(1)) : null;

    // Highest emission source
    const activeCatEntries = Array.from(catAgg.entries()).map(([category, agg]) => ({ category, co2e: agg.co2e }));
    let highest = null;
    if (activeCatEntries.length > 0) {
      activeCatEntries.sort((a, b) => b.co2e - a.co2e);
      highest = { category: activeCatEntries[0].category, co2e_kg: parseFloat(activeCatEntries[0].co2e.toFixed(2)) };
    }

    // Trend
    const startD = parseUtcDate(range.start);
    const endD = parseUtcDate(range.end);
    const days = Math.round((endD - startD) / 86400000) + 1;
    const trendStep = days > 90 ? 7 : 1;
    const trend = [];
    const activeCats = activeCatEntries.map((r) => r.category);
    const categoryTrend = [];

    for (let i = days - 1; i >= 0; i -= trendStep) {
      const d = new Date(endD);
      d.setUTCDate(d.getUTCDate() - i);
      const ds = d.toISOString().slice(0, 10);
      const rangeEnd = trendStep > 1
        ? (() => { const r = new Date(d); r.setUTCDate(r.getUTCDate() + trendStep - 1); return r.toISOString().slice(0, 10); })()
        : ds;

      const sliceRecords = scopedUserRecords.filter((r) => isDateBetween(r.recorded_at, ds, rangeEnd));
      const sliceTotal = sliceRecords.reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
      trend.push({ date: ds, co2e: parseFloat(sliceTotal.toFixed(2)) });

      const point = { date: ds };
      for (const cat of activeCats) {
        const catSum = sliceRecords
          .filter((r) => r.category === cat)
          .reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
        point[cat] = parseFloat(catSum.toFixed(2));
      }
      categoryTrend.push(point);
    }

    // Org / sustainability data
    let reductionTarget = null;
    let renewableTarget = null;
    let baselineYear = null;
    let reductionPct = null;
    if (org) {
      const sp = await db.findOne('sustainability_profiles', 'org_id', org.id);
      if (sp) {
        reductionTarget = sp.carbon_reduction_target;
        renewableTarget = sp.renewable_energy_percentage;
        baselineYear = sp.baseline_year;
      }
    }
    if (prevYearTotal > 0 && totalCo2e > 0) {
      reductionPct = parseFloat(((prevYearTotal - totalCo2e) / prevYearTotal * 100).toFixed(1));
    }

    // Sustainability score
    let score = 50;
    if (reductionPct !== null && reductionPct > 0) score += Math.min(reductionPct, 25);
    if (renewableTarget) score += Math.min(renewableTarget / 4, 15);
    if (totalCo2e === 0 && activeCatEntries.length === 0) score = 0;
    score = Math.max(0, Math.min(100, Math.round(score)));

    // Monthly target progress
    let targetProgress = null;
    if (reductionTarget && prevTotal > 0) {
      const m = String(reductionTarget).match(/(\d+)%/);
      if (m) {
        const pct = parseFloat(m[1]);
        const target = prevTotal * (1 - pct / 100);
        targetProgress = {
          target_co2e: parseFloat(target.toFixed(2)),
          actual_co2e: totalCo2e,
          progress_pct: parseFloat(Math.min(100, Math.max(0, (prevTotal - totalCo2e) / (prevTotal - target) * 100)).toFixed(1)),
        };
      }
    }

    // Renewable usage
    const renRaw = periodRecords
      .filter((r) => r.category === 'renewable_electricity' || (r.category === 'electricity' && ['solar', 'wind', 'hydroelectric', 'renewable'].includes(r.sub_category)))
      .reduce((s, r) => s + Number(r.value || 0), 0);
    const totElecRaw = periodRecords
      .filter((r) => r.category === 'electricity' || r.category === 'renewable_electricity')
      .reduce((s, r) => s + Number(r.value || 0), 0);
    const renewableUsage = totElecRaw > 0 ? parseFloat((renRaw / totElecRaw * 100).toFixed(1)) : null;

    // IoT
    const sortedDevices = [...devices]
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .map((d) => ({
        id: d.id,
        device_code: d.device_code,
        type: d.type,
        status: d.status,
        last_seen_at: d.last_seen_at || null,
      }));
    const activeDevices = sortedDevices.filter((d) => d.status === 'active').length;
    const lastSync = sortedDevices.reduce(
      (l, d) => (d.last_seen_at && (!l || d.last_seen_at > l) ? d.last_seen_at : l),
      null
    );

    // Facility comparison
    const facilityComparison = [];
    if (org) {
      try {
        const facs = (await db.findMany('facilities', 'org_id', org.id)).filter((f) => f.is_active === 1);
        for (const f of facs) {
          const fTotal = userRecords
            .filter((r) => db.normalizeId(r.facility_id) === db.normalizeId(f.id) && isDateBetween(r.recorded_at, range.start, range.end))
            .reduce((s, r) => s + Number(r.co2e_kg || 0), 0);
          facilityComparison.push({
            id: f.id,
            name: f.name,
            type: f.type,
            location: f.location,
            co2e_kg: parseFloat(fTotal.toFixed(2)),
          });
        }
      } catch (_) {}
    }

    // Leaderboard
    let leaderboardRank = null;
    try {
      const userTotals = new Map();
      for (const r of allRecords) {
        if (!isDateBetween(r.recorded_at, range.start, range.end)) continue;
        const uidKey = db.normalizeId(r.user_id);
        userTotals.set(uidKey, (userTotals.get(uidKey) || 0) + Number(r.co2e_kg || 0));
      }
      const ranked = Array.from(userTotals.entries())
        .map(([uidKey, t]) => ({ user_id: uidKey, t }))
        .sort((a, b) => a.t - b.t);
      const rank = ranked.findIndex((u) => u.user_id === userId) + 1;
      if (rank > 0) leaderboardRank = { rank, total_users: ranked.length };
    } catch (_) {}

    // Recommendations
    let recommendations = [];
    try {
      recommendations = [await getRecommendations(userId, db, days)];
    } catch (_) {}

    // Recent activity & badges
    const recentActivity = [...userRecords]
      .sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')))
      .slice(0, 15)
      .map((r) => ({
        id: r.id,
        category: r.category,
        source: r.source,
        value: r.value,
        unit: r.unit,
        co2e_kg: r.co2e_kg,
        scope: r.scope || null,
        sub_category: r.sub_category || null,
        notes: r.notes || null,
        recorded_at: r.recorded_at,
      }));

    const badgeMap = new Map(allBadges.map((b) => [db.normalizeId(b.id), b]));
    const badges = userBadges
      .map((ub) => {
        const b = badgeMap.get(db.normalizeId(ub.badge_id));
        if (!b) return null;
        return {
          id: b.id,
          name: b.name,
          description: b.description,
          icon: b.icon,
          earned_at: ub.earned_at,
        };
      })
      .filter(Boolean)
      .sort((a, b) => String(b.earned_at || '').localeCompare(String(a.earned_at || '')));

    const electricityConsumption = by_category.electricity;
    const fuelConsumption = by_category.fuel;

    res.json({
      period: range.label,
      date_range: { start: range.start, end: range.end },
      total_co2e: totalCo2e,
      monthly_co2e: monthlyCo2e,
      annual_co2e: annualCo2e,
      electricity_consumption_kwh: electricityConsumption.raw_value,
      electricity_consumption_unit: electricityConsumption.unit || 'kWh',
      electricity_has_data: electricityConsumption.has_data,
      fuel_consumption: fuelConsumption.raw_value,
      fuel_consumption_unit: fuelConsumption.unit || 'L',
      fuel_has_data: fuelConsumption.has_data,
      by_category,
      by_scope,
      previous_period: { total_co2e: prevTotal, change_pct: periodChange, label: 'vs previous period' },
      previous_year: { total_co2e: prevYearTotal, change_pct: yearChange, label: 'vs same period last year' },
      carbon_reduction_pct: reductionPct,
      monthly_target_progress: targetProgress,
      baseline_year: baselineYear,
      reduction_target: reductionTarget,
      highest_emission_source: highest,
      sustainability_score: score,
      renewable_energy_usage: renewableUsage,
      renewable_energy_target: renewableTarget,
      leaderboard_rank: leaderboardRank,
      trend,
      category_trend: categoryTrend,
      facility_comparison: facilityComparison,
      iot_status: { total_devices: sortedDevices.length, active_devices: activeDevices, devices: sortedDevices, last_sync: lastSync },
      recent_activity: recentActivity,
      badges,
      recommendations,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

module.exports = router;
module.exports.getDateRange = getDateRange;
module.exports.prevPeriod = prevPeriod;
module.exports.isValidDateStr = isValidDateStr;
