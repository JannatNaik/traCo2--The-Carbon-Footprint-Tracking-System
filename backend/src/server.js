const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const app = require('./app');
const PORT = process.env.PORT || 5000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`traCO2 API running on port ${PORT} (0.0.0.0)`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
