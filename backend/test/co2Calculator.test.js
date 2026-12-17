const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { calculateCO2e } = require('../src/lib/co2Calculator');
const { ensureTestSeed } = require('./helpers/seedTestDb');

describe('Module: Carbon Calculation Engine Unit Tests (TDD)', () => {
  before(async () => {
    await ensureTestSeed();
  });

  test('calculateCO2e should accurately calculate values using database factors', async () => {
    const gridRes = await calculateCO2e('electricity', 'grid', 250, db);
    assert.strictEqual(gridRes, 205.0);

    const petrolRes = await calculateCO2e('transport', 'petrol', 10, db);
    assert.strictEqual(petrolRes, 23.1);

    const veganRes = await calculateCO2e('food', 'vegan', 15, db);
    assert.strictEqual(veganRes, 30.0);

    const wasteRes = await calculateCO2e('waste', 'general', 4.5, db);
    assert.strictEqual(wasteRes, 11.25);

    const waterRes = await calculateCO2e('water', 'tap', 1000, db);
    assert.strictEqual(waterRes, 0.344);

    const hydroRes = await calculateCO2e('electricity', 'hydroelectric', 1000, db);
    assert.strictEqual(hydroRes, 24.0);

    const windRes = await calculateCO2e('electricity', 'wind', 1000, db);
    assert.strictEqual(windRes, 11.0);
  });

  test('calculateCO2e should throw a clear error when a carbon factor is missing', async () => {
    await assert.rejects(
      () => calculateCO2e('non_existent_category', 'imaginary_fuel', 10, db),
      /No carbon factor found/
    );
  });
});
