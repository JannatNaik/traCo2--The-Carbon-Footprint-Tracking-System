const db = require('./index');
const { seedBaselineData } = require('./seedData');
const { seedDummyUser } = require('./seedDummy');

(async () => {
  console.log('Seeding Firebase Realtime Database...');
  await seedBaselineData(db);
  const dummyResult = await seedDummyUser(db);
  console.log(
    `Seeded dummy user (${dummyResult.email} / ${dummyResult.password}) ` +
    `with ${dummyResult.daysSeeded} days of logs (${dummyResult.recordsInserted} records)`
  );
  console.log('Seeding complete!');
  process.exit(0);
})().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
