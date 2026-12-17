const db = require('./index');
const { nowIso } = require('../lib/dateUtils');

const factors = [
  { category: 'electricity', fuel_or_source_type: 'hydroelectric', factor_value: 0.024, unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
  { category: 'electricity', fuel_or_source_type: 'wind',          factor_value: 0.011, unit: 'kg CO2e/kWh', scope: 'scope_2', source_reference: 'CEA India CO2 Baseline Database v18' },
];

(async () => {
  const existing = await db.findMany('carbon_factors', 'category', 'electricity');
  for (const f of factors) {
    if (!existing.some((e) => e.fuel_or_source_type === f.fuel_or_source_type)) {
      await db.insert('carbon_factors', { ...f, version: '1.0', updated_at: nowIso() });
    }
  }
  const rows = (await db.findMany('carbon_factors', 'category', 'electricity'))
    .sort((a, b) => b.factor_value - a.factor_value);
  console.log('Electricity factors now in Firebase RTDB:');
  rows.forEach((r) => console.log(' ', r.fuel_or_source_type.padEnd(16), r.factor_value, r.unit));
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
