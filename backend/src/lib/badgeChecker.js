const defaultDb = require('../db');
const { isDateBetween, nowIso } = require('./dateUtils');

async function checkAndAwardBadges(userId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const badges = await database.getAll('badges');
  const userEarned = await database.findMany('user_badges', 'user_id', uid);
  const earnedBadgeIds = new Set(userEarned.map((ub) => database.normalizeId(ub.badge_id)));

  const records = await database.findMany('emission_records', 'user_id', uid);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const monthEnd = now.toISOString().slice(0, 10);
  const monthRecords = records.filter((r) => isDateBetween(r.recorded_at, monthStart, monthEnd));

  const sumCategory = (cat) =>
    monthRecords
      .filter((r) => (cat ? r.category === cat : true))
      .reduce((sum, r) => sum + Number(r.co2e_kg || 0), 0);

  for (const badge of badges) {
    if (earnedBadgeIds.has(database.normalizeId(badge.id))) continue;

    let earned = false;
    if (badge.criteria_type === 'records_count') {
      earned = records.length >= badge.criteria_value;
    } else if (badge.criteria_type === 'total_monthly_max') {
      const total = sumCategory(null);
      earned = total > 0 && total <= badge.criteria_value;
    } else if (badge.criteria_type === 'transport_monthly_max') {
      const total = sumCategory('transport');
      earned = total > 0 && total <= badge.criteria_value;
    } else if (badge.criteria_type === 'electricity_monthly_max') {
      const total = sumCategory('electricity');
      earned = total > 0 && total <= badge.criteria_value;
    } else if (badge.criteria_type === 'waste_monthly_max') {
      const total = sumCategory('waste');
      earned = total > 0 && total <= badge.criteria_value;
    }

    if (earned) {
      await database.setByKey('user_badges', `${uid}_${badge.id}`, {
        user_id: uid,
        badge_id: badge.id,
        earned_at: nowIso(),
      });
    }
  }
}

module.exports = { checkAndAwardBadges };
