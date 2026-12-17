const defaultDb = require('./index');
const { seedBaselineData } = require('./seedData');
const { calculateCO2e } = require('../lib/co2Calculator');
const { checkAndAwardBadges } = require('../lib/badgeChecker');
const { daysAgoDateStr, nowIso } = require('../lib/dateUtils');

async function seedDummyForEmail(targetEmail, database = defaultDb) {
  await seedBaselineData(database);

  const user = await database.findOne('users', 'email', targetEmail);
  if (!user) {
    throw new Error(`User with email '${targetEmail}' not found in database.`);
  }
  const userId = user.id;

  // Ensure user_profile defaults exist without wiping custom fields
  const existingProfile = await database.getByKey('user_profile', userId);
  if (!existingProfile || !existingProfile.vehicle_mileage_kmpl) {
    await database.upsertByKey('user_profile', userId, {
      user_id: userId,
      vehicle_type: existingProfile?.vehicle_type || 'Fleet Van',
      fuel_type: existingProfile?.fuel_type || 'petrol',
      vehicle_mileage_kmpl: existingProfile?.vehicle_mileage_kmpl || 15.5,
      electricity_meter_type: existingProfile?.electricity_meter_type || 'smart',
      kwh_per_unit: existingProfile?.kwh_per_unit || 1.0,
      diet_type: existingProfile?.diet_type || 'vegetarian',
      location: existingProfile?.location || 'Mumbai, India',
    });
  }

  // Ensure organization, operational_details, and sustainability_profile exist
  let org = await database.findOne('organizations', 'user_id', userId);
  const now = nowIso();
  if (!org) {
    org = await database.insert('organizations', {
      user_id: userId,
      name: `${user.name || 'TraCO2'} Organization`,
      type: 'Enterprise',
      industry_sector: 'Technology',
      country: 'India',
      state: 'Maharashtra',
      city: 'Mumbai',
      created_at: now,
      updated_at: now,
    });
  }

  const existingOp = await database.findOne('operational_details', 'org_id', org.id);
  if (!existingOp) {
    await database.insert('operational_details', {
      org_id: org.id,
      number_of_employees: '120',
      number_of_facilities: 2,
      monthly_production_qty: 1000,
      production_unit: 'units',
      created_at: now,
      updated_at: now,
    });
  }

  const existingSp = await database.findOne('sustainability_profiles', 'org_id', org.id);
  if (!existingSp) {
    await database.insert('sustainability_profiles', {
      org_id: org.id,
      baseline_year: 2025,
      carbon_reduction_target: '25% annual',
      renewable_energy_percentage: 50,
      is_complete: 1,
      created_at: now,
      updated_at: now,
    });
  }

  // Clear previous emission_records for clean re-seed
  await database.removeByField('emission_records', 'user_id', userId);

  let inserted = 0;
  const insertRec = async (category, subCategory, source, value, unit, co2e_kg, scope, recorded_at, notes = null) => {
    await database.insert('emission_records', {
      user_id: userId,
      category,
      sub_category: subCategory,
      source,
      value,
      unit,
      co2e_kg,
      scope,
      facility_id: null,
      emission_factor_id: null,
      notes,
      recorded_at,
      updated_at: recorded_at,
    });
    inserted += 1;
  };

  // 1. 2025 Baseline records (for baseline comparison & annual targets)
  await insertRec('electricity', 'grid', 'manual', 1400, 'kWh', await calculateCO2e('electricity', 'grid', 1400, database), 'scope_2', '2025-06-15T10:00:00.000Z', '2025 Baseline Grid');
  await insertRec('transport', 'petrol', 'manual', 600, 'km', await calculateCO2e('transport', 'petrol', 40, database), 'scope_1', '2025-06-20T10:00:00.000Z', '2025 Baseline Fleet');

  // 2. Previous month (45 days ago) records for MoM comparison
  const prevMonthDate = daysAgoDateStr(42);
  await insertRec('electricity', 'grid', 'iot', 320, 'kWh', await calculateCO2e('electricity', 'grid', 320, database), 'scope_2', `${prevMonthDate}T09:00:00.000Z`, 'Prior month grid');
  await insertRec('electricity', 'solar', 'iot', 120, 'kWh', await calculateCO2e('electricity', 'solar', 120, database), 'scope_2', `${prevMonthDate}T12:00:00.000Z`, 'Prior month solar');
  await insertRec('waste', 'general', 'manual', 25, 'kg', await calculateCO2e('waste', 'general', 25, database), 'scope_3', `${prevMonthDate}T17:00:00.000Z`, 'Prior month waste');

  // 3. Recent 10 days across categories (including 1 spike for anomaly detection)
  const dailyPlans = [
    { dayOffset: 9, elecUnits: 28, elecSrc: 'grid', distKm: 35, diet: 'vegetarian', wasteKg: 3.0, wasteType: 'general', waterL: 220, fuelL: 6, renKwh: 12 },
    { dayOffset: 8, elecUnits: 32, elecSrc: 'grid', distKm: 42, diet: 'vegetarian', wasteKg: 2.5, wasteType: 'organic', waterL: 240, fuelL: 5, renKwh: 14 },
    { dayOffset: 7, elecUnits: 22, elecSrc: 'solar', distKm: 20, diet: 'vegan', wasteKg: 1.8, wasteType: 'recyclable', waterL: 190, fuelL: 0, renKwh: 20 },
    { dayOffset: 6, elecUnits: 35, elecSrc: 'grid', distKm: 48, diet: 'vegetarian', wasteKg: 3.2, wasteType: 'general', waterL: 260, fuelL: 7, renKwh: 10 },
    { dayOffset: 5, elecUnits: 29, elecSrc: 'grid', distKm: 30, diet: 'vegetarian', wasteKg: 2.1, wasteType: 'organic', waterL: 210, fuelL: 4, renKwh: 15 },
    { dayOffset: 4, elecUnits: 145, elecSrc: 'grid', distKm: 38, diet: 'mixed', wasteKg: 2.9, wasteType: 'general', waterL: 230, fuelL: 6, renKwh: 8 }, // Anomaly spike
    { dayOffset: 3, elecUnits: 24, elecSrc: 'solar', distKm: 18, diet: 'vegetarian', wasteKg: 1.5, wasteType: 'recyclable', waterL: 180, fuelL: 0, renKwh: 22 },
    { dayOffset: 2, elecUnits: 33, elecSrc: 'grid', distKm: 45, diet: 'vegetarian', wasteKg: 2.8, wasteType: 'general', waterL: 250, fuelL: 8, renKwh: 12 },
    { dayOffset: 1, elecUnits: 30, elecSrc: 'grid', distKm: 28, diet: 'vegetarian', wasteKg: 2.0, wasteType: 'organic', waterL: 205, fuelL: 5, renKwh: 16 },
    { dayOffset: 0, elecUnits: 25, elecSrc: 'solar', distKm: 22, diet: 'vegetarian', wasteKg: 1.6, wasteType: 'recyclable', waterL: 195, fuelL: 3, renKwh: 18 },
  ];

  for (const p of dailyPlans) {
    const d = daysAgoDateStr(p.dayOffset);
    await insertRec('electricity', p.elecSrc, p.dayOffset % 2 === 0 ? 'iot' : 'manual', p.elecUnits, 'kWh', await calculateCO2e('electricity', p.elecSrc, p.elecUnits, database), 'scope_2', `${d}T08:30:00.000Z`);
    const liters = parseFloat((p.distKm / 15.5).toFixed(2));
    await insertRec('transport', 'petrol', 'manual', p.distKm, 'km', await calculateCO2e('transport', 'petrol', liters, database), 'scope_1', `${d}T10:15:00.000Z`);
    await insertRec('food', p.diet, 'manual', 1, 'days', await calculateCO2e('food', p.diet, 1, database), 'scope_3', `${d}T13:00:00.000Z`);
    await insertRec('waste', p.wasteType, 'manual', p.wasteKg, 'kg', await calculateCO2e('waste', p.wasteType, p.wasteKg, database), 'scope_3', `${d}T18:45:00.000Z`);
    await insertRec('water', 'tap', 'manual', p.waterL, 'L', await calculateCO2e('water', 'tap', p.waterL, database), 'scope_3', `${d}T21:00:00.000Z`);
    if (p.fuelL > 0) {
      await insertRec('fuel', 'diesel_stationary', 'manual', p.fuelL, 'L', await calculateCO2e('fuel', 'diesel_stationary', p.fuelL, database), 'scope_1', `${d}T09:00:00.000Z`);
    }
    if (p.renKwh > 0) {
      await insertRec('renewable_electricity', 'solar_ppa', 'iot', p.renKwh, 'kWh', await calculateCO2e('renewable_electricity', 'solar_ppa', p.renKwh, database), 'scope_2', `${d}T16:00:00.000Z`);
    }
  }

  // 4. Seed Carbon Goals & Sample Projects if none exist
  const existingGoals = await database.getByKey('carbon_goals', userId);
  if (!existingGoals) {
    await database.setByKey('carbon_goals', userId, {
      user_id: userId,
      baseline_year: 2025,
      monthly_reduction_target_pct: 10,
      annual_reduction_target_pct: 25,
      updated_at: now,
    });
  }

  const existingProjects = await database.findMany('sustainability_projects', 'user_id', userId);
  if (existingProjects.length === 0) {
    await database.insert('sustainability_projects', {
      user_id: userId,
      title: 'Rooftop solar installation',
      category: 'rooftop_solar',
      description: '25 kW rooftop solar PV array on main facility.',
      assigned_to: user.name || targetEmail,
      budget: 950000,
      budget_currency: 'INR',
      deadline: '2027-06-30',
      expected_reduction_kg: 1200,
      actual_reduction_kg: 480,
      progress_pct: 40,
      status: 'in_progress',
      evidence_files: [],
      created_at: now,
      updated_at: now,
      completed_at: null,
    });
    await database.insert('sustainability_projects', {
      user_id: userId,
      title: 'Waste recycling initiative',
      category: 'waste_recycling',
      description: 'Source segregation and organic composting across office & plant.',
      assigned_to: user.name || targetEmail,
      budget: 120000,
      budget_currency: 'INR',
      deadline: '2026-11-30',
      expected_reduction_kg: 300,
      actual_reduction_kg: 310,
      progress_pct: 100,
      status: 'completed',
      evidence_files: [],
      created_at: now,
      updated_at: now,
      completed_at: now,
    });
  }

  await checkAndAwardBadges(userId, database);

  return { userId, email: targetEmail, recordsInserted: inserted };
}

if (require.main === module) {
  const email = process.argv[2] || 'snehkishor41@gmail.com';
  seedDummyForEmail(email)
    .then((res) => {
      console.log('Dummy data seeded for user:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedDummyForEmail };
