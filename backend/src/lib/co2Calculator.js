const defaultDb = require('../db');

/**
 * Calculate CO2e from a carbon_factors lookup in Firebase RTDB.
 * NEVER hardcode factor values here — always query the DB.
 */
async function calculateCO2e(category, sourceType, value, database = defaultDb) {
  const factors = await database.findMany('carbon_factors', 'category', category);
  const row = factors.find((f) => f.fuel_or_source_type === sourceType);

  if (!row) {
    throw new Error(`No carbon factor found for category='${category}' source='${sourceType}'`);
  }

  return parseFloat((value * row.factor_value).toFixed(4));
}

module.exports = { calculateCO2e };
