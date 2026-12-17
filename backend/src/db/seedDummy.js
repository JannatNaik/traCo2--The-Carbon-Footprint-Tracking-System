const bcrypt = require('bcryptjs');
const defaultDb = require('./index');
const { calculateCO2e } = require('../lib/co2Calculator');
const { checkAndAwardBadges } = require('../lib/badgeChecker');
const { daysAgoDateStr, nowIso } = require('../lib/dateUtils');

const DUMMY_USER = {
  name: 'Dummy User (10-Day Logs)',
  email: 'dummy.user@traco2.local',
  password: 'DummyUser@2026',
  profile: {
    vehicle_type: 'Car',
    fuel_type: 'petrol',
    vehicle_mileage_kmpl: 16.5,
    electricity_meter_type: 'smart',
    kwh_per_unit: 1.0,
    diet_type: 'vegetarian',
    location: 'Mumbai, India',
  },
};

/**
 * Seeds the dummy user with 10 days of continuous emission logs across all categories in Firebase RTDB.
 */
async function seedDummyUser(database = defaultDb) {
  const userHash = bcrypt.hashSync(DUMMY_USER.password, 10);

  let user = await database.findOne('users', 'email', DUMMY_USER.email);
  let userId;

  if (user) {
    userId = user.id;
    await database.update('users', userId, {
      name: DUMMY_USER.name,
      password_hash: userHash,
      is_active: 1,
    });
  } else {
    const created = await database.insert('users', {
      name: DUMMY_USER.name,
      email: DUMMY_USER.email,
      password_hash: userHash,
      profile_pic_url: null,
      is_active: 1,
      registration_complete: 1,
      created_at: nowIso(),
    });
    userId = created.id;
  }

  await database.setByKey('user_profile', userId, {
    user_id: userId,
    ...DUMMY_USER.profile,
  });

  await database.removeByField('emission_records', 'user_id', userId);
  await database.removeByField('user_badges', 'user_id', userId);

  const dailyPlans = [
    { dayOffset: 9, elecUnits: 9.5,  elecSrc: 'grid',      distKm: 22.0, diet: 'vegetarian', wasteKg: 1.5, wasteType: 'general',    waterL: 180, fuelL: 5.0, vehicleKm: 40, mfgKg: 10, purchKg: 8,  renKwh: 3.0 },
    { dayOffset: 8, elecUnits: 11.0, elecSrc: 'grid',      distKm: 28.5, diet: 'vegetarian', wasteKg: 1.2, wasteType: 'organic',    waterL: 210, fuelL: 4.0, vehicleKm: 55, mfgKg: 12, purchKg: 6,  renKwh: 2.0 },
    { dayOffset: 7, elecUnits: 7.2,  elecSrc: 'solar',     distKm: 14.0, diet: 'vegan',      wasteKg: 0.8, wasteType: 'recyclable', waterL: 160, fuelL: 0.0, vehicleKm: 0,  mfgKg: 8,  purchKg: 4,  renKwh: 5.0 },
    { dayOffset: 6, elecUnits: 12.4, elecSrc: 'grid',      distKm: 31.0, diet: 'vegetarian', wasteKg: 2.0, wasteType: 'general',    waterL: 240, fuelL: 6.0, vehicleKm: 70, mfgKg: 15, purchKg: 10, renKwh: 1.0 },
    { dayOffset: 5, elecUnits: 8.8,  elecSrc: 'grid',      distKm: 19.5, diet: 'vegetarian', wasteKg: 1.4, wasteType: 'organic',    waterL: 195, fuelL: 3.5, vehicleKm: 35, mfgKg: 9,  purchKg: 7,  renKwh: 2.5 },
    { dayOffset: 4, elecUnits: 10.5, elecSrc: 'grid',      distKm: 25.0, diet: 'mixed',      wasteKg: 1.8, wasteType: 'general',    waterL: 220, fuelL: 5.5, vehicleKm: 60, mfgKg: 11, purchKg: 9,  renKwh: 0.0 },
    { dayOffset: 3, elecUnits: 6.0,  elecSrc: 'renewable', distKm: 12.0, diet: 'vegetarian', wasteKg: 0.9, wasteType: 'recyclable', waterL: 150, fuelL: 0.0, vehicleKm: 0,  mfgKg: 6,  purchKg: 3,  renKwh: 6.0 },
    { dayOffset: 2, elecUnits: 13.0, elecSrc: 'grid',      distKm: 34.0, diet: 'vegetarian', wasteKg: 2.2, wasteType: 'general',    waterL: 250, fuelL: 7.0, vehicleKm: 80, mfgKg: 14, purchKg: 11, renKwh: 0.0 },
    { dayOffset: 1, elecUnits: 10.2, elecSrc: 'grid',      distKm: 20.5, diet: 'vegetarian', wasteKg: 1.3, wasteType: 'organic',    waterL: 200, fuelL: 4.5, vehicleKm: 45, mfgKg: 10, purchKg: 8,  renKwh: 1.5 },
    { dayOffset: 0, elecUnits: 8.0,  elecSrc: 'solar',     distKm: 16.0, diet: 'vegetarian', wasteKg: 1.0, wasteType: 'general',    waterL: 175, fuelL: 2.0, vehicleKm: 20, mfgKg: 7,  purchKg: 5,  renKwh: 4.0 },
  ];

  let totalRecordsInserted = 0;

  const insertRec = async (category, value, unit, co2e_kg, recorded_at) => {
    await database.insert('emission_records', {
      user_id: userId,
      category,
      source: 'manual',
      value,
      unit,
      co2e_kg,
      recorded_at,
      scope: null,
      sub_category: null,
      facility_id: null,
      emission_factor_id: null,
      notes: null,
      updated_at: recorded_at,
    });
    totalRecordsInserted += 1;
  };

  for (const plan of dailyPlans) {
    const baseDate = daysAgoDateStr(plan.dayOffset);

    await insertRec('electricity', plan.elecUnits, 'kWh', await calculateCO2e('electricity', plan.elecSrc, plan.elecUnits, database), `${baseDate}T08:30:00.000Z`);

    const liters = parseFloat((plan.distKm / DUMMY_USER.profile.vehicle_mileage_kmpl).toFixed(2));
    await insertRec('transport', plan.distKm, 'km', await calculateCO2e('transport', 'petrol', liters, database), `${baseDate}T10:15:00.000Z`);

    await insertRec('food', 1, 'days', await calculateCO2e('food', plan.diet, 1, database), `${baseDate}T13:00:00.000Z`);
    await insertRec('waste', plan.wasteKg, 'kg', await calculateCO2e('waste', plan.wasteType, plan.wasteKg, database), `${baseDate}T18:45:00.000Z`);
    await insertRec('water', plan.waterL, 'L', await calculateCO2e('water', 'tap', plan.waterL, database), `${baseDate}T21:00:00.000Z`);

    if (plan.fuelL > 0) {
      await insertRec('fuel', plan.fuelL, 'L', await calculateCO2e('fuel', 'diesel_stationary', plan.fuelL, database), `${baseDate}T09:00:00.000Z`);
    }
    if (plan.vehicleKm > 0) {
      const vehLiters = parseFloat((plan.vehicleKm / 12).toFixed(2));
      await insertRec('vehicle', plan.vehicleKm, 'km', await calculateCO2e('vehicle', 'diesel_fleet', vehLiters, database), `${baseDate}T11:00:00.000Z`);
    }
    if (plan.mfgKg > 0) {
      await insertRec('manufacturing', plan.mfgKg, 'kg', await calculateCO2e('manufacturing', 'cement_production', plan.mfgKg, database), `${baseDate}T14:00:00.000Z`);
    }
    if (plan.purchKg > 0) {
      await insertRec('purchased_goods', plan.purchKg, 'kg', await calculateCO2e('purchased_goods', 'plastic', plan.purchKg, database), `${baseDate}T15:00:00.000Z`);
    }
    if (plan.renKwh > 0) {
      await insertRec('renewable_electricity', plan.renKwh, 'kWh', await calculateCO2e('renewable_electricity', 'solar_ppa', plan.renKwh, database), `${baseDate}T16:00:00.000Z`);
    }
  }

  await checkAndAwardBadges(userId, database);

  return {
    userId,
    email: DUMMY_USER.email,
    password: DUMMY_USER.password,
    daysSeeded: dailyPlans.length,
    recordsInserted: totalRecordsInserted,
  };
}

if (require.main === module) {
  (async () => {
    console.log('Seeding dummy user and 10 days of emission logs to Firebase RTDB...');
    const result = await seedDummyUser();
    console.log('Seeded successfully!');
    console.log('Account Email:   ', result.email);
    console.log('Account Password:', result.password);
    console.log('Days Seeded:     ', result.daysSeeded);
    console.log('Records Count:   ', result.recordsInserted);
    process.exit(0);
  })().catch((err) => {
    console.error('Seed dummy failed:', err);
    process.exit(1);
  });
}

module.exports = { seedDummyUser, DUMMY_USER };
