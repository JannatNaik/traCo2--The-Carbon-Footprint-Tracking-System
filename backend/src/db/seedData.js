const bcrypt = require('bcryptjs');
const defaultDb = require('./index');
const { nowIso } = require('../lib/dateUtils');

const CORE_FACTORS = [
  { category: 'electricity', fuel_or_source_type: 'grid',          factor_value: 0.82,     unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'coal',          factor_value: 0.80,     unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'natural_gas',   factor_value: 0.40,     unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'renewable',     factor_value: 0.10,     unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'solar',         factor_value: 0.05,     unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'hydroelectric', factor_value: 0.024,    unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'wind',          factor_value: 0.011,    unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'transport',   fuel_or_source_type: 'petrol',        factor_value: 2.31,     unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6 WG3' },
  { category: 'transport',   fuel_or_source_type: 'diesel',        factor_value: 2.68,     unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6 WG3' },
  { category: 'transport',   fuel_or_source_type: 'electric',      factor_value: 0.00,     unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6 WG3' },
  { category: 'transport',   fuel_or_source_type: 'cng',           factor_value: 1.96,     unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6 WG3' },
  { category: 'food',        fuel_or_source_type: 'vegan',         factor_value: 2.00,     unit: 'kg CO2e/day', scope: 'scope_3', source_reference: 'Our World in Data / Poore & Nemecek 2018' },
  { category: 'food',        fuel_or_source_type: 'vegetarian',    factor_value: 2.50,     unit: 'kg CO2e/day', scope: 'scope_3', source_reference: 'Our World in Data / Poore & Nemecek 2018' },
  { category: 'food',        fuel_or_source_type: 'non-vegetarian',factor_value: 5.00,     unit: 'kg CO2e/day', scope: 'scope_3', source_reference: 'Our World in Data / Poore & Nemecek 2018' },
  { category: 'food',        fuel_or_source_type: 'mixed',         factor_value: 3.50,     unit: 'kg CO2e/day', scope: 'scope_3', source_reference: 'Our World in Data / Poore & Nemecek 2018' },
  { category: 'waste',       fuel_or_source_type: 'general',       factor_value: 2.50,     unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'IPCC Guidelines for National GHG Inventories' },
  { category: 'waste',       fuel_or_source_type: 'organic',       factor_value: 1.20,     unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'IPCC Guidelines for National GHG Inventories' },
  { category: 'waste',       fuel_or_source_type: 'recyclable',    factor_value: 0.50,     unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'IPCC Guidelines for National GHG Inventories' },
  { category: 'water',       fuel_or_source_type: 'tap',           factor_value: 0.000344, unit: 'kg CO2e/L',   scope: 'scope_3', source_reference: 'Water UK / DEFRA 2023' },
  { category: 'water',       fuel_or_source_type: 'bottled',       factor_value: 0.000544, unit: 'kg CO2e/L',   scope: 'scope_3', source_reference: 'Water UK / DEFRA 2023' },
];

const ENTERPRISE_FACTORS = [
  { category: 'fuel',                  fuel_or_source_type: 'diesel_stationary',      factor_value: 2.68, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'fuel',                  fuel_or_source_type: 'natural_gas_stationary', factor_value: 2.02, unit: 'kg CO2e/m³',  scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'fuel',                  fuel_or_source_type: 'lpg',                    factor_value: 1.51, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'fuel',                  fuel_or_source_type: 'furnace_oil',            factor_value: 3.15, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'vehicle',               fuel_or_source_type: 'petrol_fleet',           factor_value: 2.31, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'vehicle',               fuel_or_source_type: 'diesel_fleet',           factor_value: 2.68, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'vehicle',               fuel_or_source_type: 'cng_fleet',              factor_value: 1.96, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'vehicle',               fuel_or_source_type: 'ev_fleet',               factor_value: 0.00, unit: 'kg CO2e/L',   scope: 'scope_1', source_reference: 'Zero tailpipe' },
  { category: 'manufacturing',         fuel_or_source_type: 'cement_production',      factor_value: 0.62, unit: 'kg CO2e/kg',  scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'manufacturing',         fuel_or_source_type: 'steel_production',       factor_value: 1.85, unit: 'kg CO2e/kg',  scope: 'scope_1', source_reference: 'World Steel Association' },
  { category: 'manufacturing',         fuel_or_source_type: 'chemical_process',       factor_value: 2.20, unit: 'kg CO2e/kg',  scope: 'scope_1', source_reference: 'IPCC AR6' },
  { category: 'purchased_goods',       fuel_or_source_type: 'paper',                  factor_value: 1.09, unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'DEFRA 2023' },
  { category: 'purchased_goods',       fuel_or_source_type: 'plastic',                factor_value: 3.10, unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'DEFRA 2023' },
  { category: 'purchased_goods',       fuel_or_source_type: 'metal',                  factor_value: 1.46, unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'DEFRA 2023' },
  { category: 'purchased_goods',       fuel_or_source_type: 'textile',                factor_value: 15.0, unit: 'kg CO2e/kg',  scope: 'scope_3', source_reference: 'DEFRA 2023' },
  { category: 'renewable_electricity', fuel_or_source_type: 'solar_ppa',              factor_value: 0.00, unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'GHG Protocol Scope 2' },
  { category: 'renewable_electricity', fuel_or_source_type: 'wind_ppa',               factor_value: 0.00, unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'GHG Protocol Scope 2' },
  { category: 'renewable_electricity', fuel_or_source_type: 'rec_purchased',          factor_value: 0.00, unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'GHG Protocol Scope 2' },
];

const BADGES = [
  { name: 'Eco Starter',    description: 'Logged your first emission record',   icon: '🌱', criteria_type: 'records_count',           criteria_value: 1 },
  { name: 'Green Commuter', description: 'Kept transport CO2e under 50 kg/month', icon: '🚲', criteria_type: 'transport_monthly_max',   criteria_value: 50 },
  { name: 'Energy Saver',   description: 'Electricity CO2e under 80 kg/month',  icon: '⚡', criteria_type: 'electricity_monthly_max', criteria_value: 80 },
  { name: 'Eco Champion',   description: 'Total CO2e under 150 kg in a month',  icon: '🏆', criteria_type: 'total_monthly_max',       criteria_value: 150 },
  { name: 'Zero Waster',    description: 'Waste CO2e under 10 kg/month',        icon: '♻️', criteria_type: 'waste_monthly_max',       criteria_value: 10 },
];

function buildChallenges() {
  const now = new Date();
  const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const endMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  const weekStart = new Date(now.getTime() - 3 * 86400000).toISOString().slice(0, 10);
  const weekEnd = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  return [
    { title: 'Low Carbon Month', description: 'Keep total CO2e under 200 kg this month', start_date: startMonth, end_date: endMonth, reward_credits: 100, target_co2e_kg: 200 },
    { title: 'Green Commute Week', description: 'Keep transport CO2e under 20 kg this week', start_date: weekStart, end_date: weekEnd, reward_credits: 50, target_co2e_kg: 20 },
  ];
}

/**
 * Seeds baseline factors, badges, challenges, admin, demo user, and optionally dummy user.
 */
async function seedBaselineData(database = defaultDb) {
  const existingFactors = await database.getAll('carbon_factors');
  const factorKeys = new Set(existingFactors.map((f) => `${f.category}::${f.fuel_or_source_type}`));

  for (const f of [...CORE_FACTORS, ...ENTERPRISE_FACTORS]) {
    const key = `${f.category}::${f.fuel_or_source_type}`;
    if (!factorKeys.has(key)) {
      await database.insert('carbon_factors', {
        ...f,
        version: '1.0',
        valid_from: null,
        valid_to: null,
        updated_at: nowIso(),
      });
      factorKeys.add(key);
    }
  }

  const existingBadges = await database.getAll('badges');
  const badgeNames = new Set(existingBadges.map((b) => b.name));
  for (const b of BADGES) {
    if (!badgeNames.has(b.name)) {
      await database.insert('badges', b);
      badgeNames.add(b.name);
    }
  }

  const existingChallenges = await database.getAll('challenges');
  const challengeTitles = new Set(existingChallenges.map((c) => c.title));
  for (const c of buildChallenges()) {
    if (!challengeTitles.has(c.title)) {
      await database.insert('challenges', c);
      challengeTitles.add(c.title);
    }
  }

  const existingAdmin = await database.findOne('admins', 'email', 'admin@traco2.local');
  if (!existingAdmin) {
    const adminHash = bcrypt.hashSync('Admin@1234', 10);
    await database.insert('admins', {
      name: 'Super Admin',
      email: 'admin@traco2.local',
      password_hash: adminHash,
      created_at: nowIso(),
    });
  }

  const existingDemo = await database.findOne('users', 'email', 'demo@traco2.local');
  if (!existingDemo) {
    const userHash = bcrypt.hashSync('User@1234', 10);
    const demoUser = await database.insert('users', {
      name: 'Demo User',
      email: 'demo@traco2.local',
      password_hash: userHash,
      profile_pic_url: null,
      is_active: 1,
      registration_complete: 1,
      created_at: nowIso(),
    });
    await database.setByKey('user_profile', demoUser.id, {
      user_id: demoUser.id,
      vehicle_type: 'Car',
      fuel_type: 'petrol',
      vehicle_mileage_kmpl: 15,
      diet_type: 'mixed',
    });
  }
}

module.exports = {
  CORE_FACTORS,
  ENTERPRISE_FACTORS,
  BADGES,
  buildChallenges,
  seedBaselineData,
};
