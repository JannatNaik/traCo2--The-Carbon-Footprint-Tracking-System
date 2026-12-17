const defaultDb = require('../db');
const { isDateBetween } = require('./dateUtils');

const SUGGESTIONS = {
  electricity: {
    text: 'Switch to LED bulbs and unplug idle appliances. Consider a solar rooftop.',
    saving_estimate_pct: 0.20,
  },
  transport: {
    text: 'Carpool, use public transport, or switch to an EV for daily commutes.',
    saving_estimate_pct: 0.30,
  },
  food: {
    text: 'Reduce red meat consumption and prefer locally sourced seasonal produce.',
    saving_estimate_pct: 0.25,
  },
  waste: {
    text: 'Compost organic waste and increase recyclable separation at source.',
    saving_estimate_pct: 0.40,
  },
  water: {
    text: 'Fix leaky taps and install low-flow fixtures to reduce water heating emissions.',
    saving_estimate_pct: 0.15,
  },
};

function getDateRange(daysBack, refDate = new Date()) {
  const end = new Date(refDate);
  const start = new Date(refDate);
  start.setDate(start.getDate() - daysBack);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

async function getRecommendations(userId, database = defaultDb, periodDays = 30) {
  const uid = database.normalizeId(userId);
  const current = getDateRange(periodDays);
  const previous = getDateRange(periodDays * 2, new Date(current.start));

  const categories = ['electricity', 'transport', 'food', 'waste', 'water'];
  const records = await database.findMany('emission_records', 'user_id', uid);

  const currentData = {};
  const previousData = {};
  for (const cat of categories) {
    currentData[cat] = 0;
    previousData[cat] = 0;
  }

  for (const r of records) {
    if (!categories.includes(r.category)) continue;
    const val = Number(r.co2e_kg || 0);
    if (isDateBetween(r.recorded_at, current.start, current.end)) {
      currentData[r.category] += val;
    } else if (isDateBetween(r.recorded_at, previous.start, previous.end)) {
      previousData[r.category] += val;
    }
  }

  let maxDelta = -Infinity;
  let topCategory = 'electricity';

  for (const cat of categories) {
    const delta = currentData[cat] - previousData[cat];
    if (delta > maxDelta) {
      maxDelta = delta;
      topCategory = cat;
    }
  }

  const suggestion = SUGGESTIONS[topCategory];
  const estimatedSaving = parseFloat((currentData[topCategory] * suggestion.saving_estimate_pct).toFixed(2));

  return {
    category: topCategory,
    current_co2e: parseFloat(currentData[topCategory].toFixed(4)),
    previous_co2e: parseFloat(previousData[topCategory].toFixed(4)),
    delta: parseFloat(maxDelta.toFixed(2)),
    suggestion: suggestion.text,
    estimated_saving_kg: estimatedSaving,
    period_days: periodDays,
  };
}

module.exports = { getRecommendations };
