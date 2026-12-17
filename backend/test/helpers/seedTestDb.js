const db = require('../../src/db');
const { seedBaselineData } = require('../../src/db/seedData');
const { seedDummyUser } = require('../../src/db/seedDummy');

let seeded = false;

async function ensureTestSeed() {
  if (seeded) return;
  await seedBaselineData(db);
  await seedDummyUser(db);
  seeded = true;
}

function buildRegistrationPayload(overrides = {}) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    fullName: 'Test Org User',
    email: `test.user.${suffix}@traco2.local`,
    password: 'SecurePassword@123',
    organizationName: 'Test Sustainability Org',
    organizationType: 'Enterprise',
    industrySector: 'Technology',
    country: 'India',
    state: 'Maharashtra',
    city: 'Mumbai',
    businessAddress: '100 Green Park Road',
    ...overrides,
  };
}

module.exports = { ensureTestSeed, buildRegistrationPayload };
