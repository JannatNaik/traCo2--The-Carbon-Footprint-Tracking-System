const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const { getRtdbMode } = require('./db/firebase');
const { PUBLIC_FOLDERS, loadStoredFile, sanitizeSegment } = require('./lib/objectStorage');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const app = express();

// Middleware
const configuredFrontendUrls = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);
const allowedOrigins = new Set([
  ...configuredFrontendUrls,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]);

app.use(cors({
  origin(origin, callback) {
    // Non-browser clients have no Origin header. Browser origins must be explicitly trusted.
    return callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve ONLY intentionally public upload folders (avatars, logos, green); block private bills & evidence
app.get('/uploads/:folder/:filename', async (req, res) => {
  try {
    const folder = String(req.params.folder || '');
    if (!PUBLIC_FOLDERS.has(folder)) {
      return res.status(403).json({ error: 'Private files require authenticated download' });
    }
    const safeName = sanitizeSegment(req.params.filename);
    const loaded = await loadStoredFile({ folder, filename: safeName });
    if (!loaded) return res.status(404).json({ error: 'File not found' });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(loaded.buffer);
  } catch (_) {
    res.status(400).json({ error: 'Invalid file request' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  const mode = getRtdbMode();
  res.json({
    status: 'ok',
    database: 'firebase-rtdb',
    mode,
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use('/api/files', require('./routes/files'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/emissions', require('./routes/emissions'));
app.use('/api/emission-factors', require('./routes/emission-factors'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/device', require('./routes/device'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/recommendations', require('./routes/recommendations'));
app.use('/api/assistant', require('./routes/assistant'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/leaderboard', require('./routes/leaderboard'));
app.use('/api/green-hub', require('./routes/green-hub'));
app.use('/api/team', require('./routes/team'));
app.use('/api/platform', require('./routes/platform'));
app.use('/api/rewards', require('./routes/rewards'));

// Admin routes
app.use('/api/admin/auth', require('./routes/admin-auth'));
app.use('/api/admin/dashboard', require('./routes/admin/dashboard'));
app.use('/api/admin/users', require('./routes/admin/users'));
app.use('/api/admin/devices', require('./routes/admin/devices'));
app.use('/api/admin/sensor-data', require('./routes/admin/sensor-data'));
app.use('/api/admin/carbon-factors', require('./routes/admin/carbon-factors'));
app.use('/api/admin/rewards', require('./routes/admin/rewards'));
app.use('/api/admin/green-content', require('./routes/admin/green-content'));

// 404 handler
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large' });
  res.status(500).json({ error: err.message || 'Internal server error' });
});

module.exports = app;
