const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { verifyRefreshToken } = require('../middleware/auth');
const { uploadRegistration } = require('../middleware/upload');
const { createRateLimiter } = require('../middleware/rateLimit');
const { validateUploadedFile } = require('../lib/fileValidator');
const { storeUploadedFile } = require('../lib/objectStorage');
const { sendPasswordResetEmail } = require('../lib/emailSender');
const { nowIso } = require('../lib/dateUtils');

const router = express.Router();

const forgotPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'forgot-pw',
  message: 'Too many password reset requests. Please try again later.',
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'reset-pw',
  message: 'Too many password reset attempts. Please try again later.',
});

function generateTokens(payload) {
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
  return { accessToken, refreshToken };
}

function setRefreshCookie(res, token) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

// POST /api/auth/register — multi-step registration
router.post('/register', (req, res) => {
  uploadRegistration(req, res, async (uploadErr) => {
    try {
      if (uploadErr) {
        console.error('Upload error:', uploadErr);
        return res.status(400).json({ error: uploadErr.message || 'File upload failed' });
      }

      const body = req.body || {};

      // Step 1 validation
      const fullName = (body.fullName || '').trim();
      const email = (body.email || '').trim();
      const password = body.password || '';
      const phone = (body.phone || '').trim();
      const designation = (body.designation || '').trim();

      if (!fullName || !email || !password) {
        return res.status(400).json({ error: 'Full name, email and password are required' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }

      const existing = await db.findOne('users', 'email', email);
      if (existing) return res.status(409).json({ error: 'Email already registered' });

      // Step 2 validation
      const organizationName = (body.organizationName || '').trim();
      const organizationType = body.organizationType || '';
      const industrySector = body.industrySector || '';
      const country = (body.country || '').trim();
      const state = (body.state || '').trim();
      const city = (body.city || '').trim();
      const businessAddress = (body.businessAddress || '').trim();

      if (!organizationName || !organizationType || !industrySector || !country || !state || !city || !businessAddress) {
        return res.status(400).json({ error: 'Organization details are incomplete' });
      }

      const hash = await bcrypt.hash(password, 10);

      const profilePicFile = req.files?.profilePicture?.[0];
      const companyLogoFile = req.files?.companyLogo?.[0];
      let profilePicUrl = null;
      let logoUrl = null;

      if (profilePicFile) {
        let validPic;
        try {
          validPic = validateUploadedFile(profilePicFile, 'image');
        } catch (vErr) {
          return res.status(400).json({ error: vErr.message });
        }
        const stored = await storeUploadedFile({
          folder: 'avatars',
          filename: `avatar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${validPic.ext}`,
          buffer: profilePicFile.buffer,
          mimeType: validPic.mimeType,
        });
        profilePicUrl = stored.public_url;
      }

      if (companyLogoFile) {
        let validLogo;
        try {
          validLogo = validateUploadedFile(companyLogoFile, 'image');
        } catch (vErr) {
          return res.status(400).json({ error: vErr.message });
        }
        const stored = await storeUploadedFile({
          folder: 'logos',
          filename: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${validLogo.ext}`,
          buffer: companyLogoFile.buffer,
          mimeType: validLogo.mimeType,
        });
        logoUrl = stored.public_url;
      }

      const timestamp = nowIso();

      const createdUser = await db.insert('users', {
        name: fullName,
        email,
        password_hash: hash,
        phone,
        designation,
        profile_pic_url: profilePicUrl,
        token_version: 0,
        is_active: 1,
        registration_complete: 1,
        created_at: timestamp,
      });
      const userId = createdUser.id;

      await db.setByKey('user_profile', userId, { user_id: userId });

      const org = await db.insert('organizations', {
        user_id: userId,
        name: organizationName,
        type: organizationType,
        industry_sector: industrySector,
        website: body.companyWebsite || '',
        logo_url: logoUrl,
        country,
        state,
        city,
        business_address: businessAddress,
        registration_number: body.registrationNumber || '',
        created_at: timestamp,
        updated_at: timestamp,
      });

      await db.insert('operational_details', {
        org_id: org.id,
        number_of_employees: body.numberOfEmployees || null,
        number_of_facilities: body.numberOfFacilities ? parseInt(body.numberOfFacilities, 10) : null,
        operating_days: body.operatingDays ? parseInt(body.operatingDays, 10) : null,
        average_operating_hours: body.averageOperatingHours ? parseFloat(body.averageOperatingHours) : null,
        monthly_production_qty: body.monthlyProductionQty ? parseFloat(body.monthlyProductionQty) : null,
        production_unit: body.productionUnit || null,
        number_of_vehicles: body.numberOfVehicles ? parseInt(body.numberOfVehicles, 10) : null,
        main_energy_sources: body.mainEnergySources || '[]',
        renewable_energy_usage: body.renewableEnergyUsage || null,
        waste_categories: body.wasteCategories || '[]',
        water_consumption: body.waterConsumption ? parseFloat(body.waterConsumption) : null,
        created_at: timestamp,
        updated_at: timestamp,
      });

      const hasAnySustainability = body.baselineYear || body.carbonReductionTarget ||
        body.renewableEnergyPercentage || body.environmentalCertifications || body.reportingPreferences;

      await db.insert('sustainability_profiles', {
        org_id: org.id,
        baseline_year: body.baselineYear ? parseInt(body.baselineYear, 10) : null,
        carbon_reduction_target: body.carbonReductionTarget || null,
        renewable_energy_percentage: body.renewableEnergyPercentage ? parseFloat(body.renewableEnergyPercentage) : null,
        environmental_certifications: body.environmentalCertifications || '[]',
        reporting_preferences: body.reportingPreferences || '[]',
        is_complete: hasAnySustainability ? 1 : 0,
        created_at: timestamp,
        updated_at: timestamp,
      });

      const payload = { id: userId, email, name: fullName, token_version: 0 };
      const { accessToken, refreshToken } = generateTokens(payload);
      setRefreshCookie(res, refreshToken);

      res.status(201).json({
        accessToken,
        user: {
          id: userId,
          name: fullName,
          email,
          profile_pic_url: profilePicUrl,
          phone,
          designation,
          organizationName,
        },
      });
    } catch (err) {
      console.error('Registration error:', err);
      res.status(500).json({ error: 'Registration failed' });
    }
  });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await db.findOne('users', 'email', email);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (!user.is_active) return res.status(403).json({ error: 'Account deactivated' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const payload = { id: user.id, email: user.email, name: user.name, token_version: user.token_version || 0 };
    const { accessToken, refreshToken } = generateTokens(payload);
    setRefreshCookie(res, refreshToken);

    res.json({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        profile_pic_url: user.profile_pic_url || null,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', verifyRefreshToken, async (req, res) => {
  try {
    const user = await db.getById('users', db.normalizeId(req.refreshUser.id));
    if (!user || !user.is_active) return res.status(403).json({ error: 'Account not found or deactivated' });

    const tokenVersion = req.refreshUser.token_version || 0;
    if (tokenVersion !== (user.token_version || 0)) {
      res.clearCookie('refreshToken');
      return res.status(401).json({ error: 'Refresh session invalidated' });
    }

    const payload = { id: user.id, email: user.email, name: user.name, token_version: user.token_version || 0 };
    const { accessToken, refreshToken } = generateTokens(payload);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  } catch (err) {
    res.status(500).json({ error: 'Token refresh failed' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('refreshToken');
  res.json({ message: 'Logged out' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', forgotPasswordLimiter, async (req, res) => {
  const genericResponse = {
    message: 'If an account with that email exists, password reset instructions have been sent.',
  };

  try {
    const email = String(req.body?.email || '').trim();
    if (!email) return res.status(400).json({ error: 'Email required' });

    const user = await db.findOne('users', 'email', email);
    if (!user) return res.json(genericResponse);

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await db.insert('password_reset_tokens', {
      user_id: user.id,
      token,
      expires_at: expiresAt,
      used: 0,
    });

    const frontendBase = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const resetUrl = `${frontendBase}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await sendPasswordResetEmail({ to: user.email, resetUrl });
    } catch (mailErr) {
      console.error('[auth] Password reset email delivery failed:', mailErr.message);
    }

    // Never return reset tokens or reveal account existence
    res.json(genericResponse);
  } catch (err) {
    res.status(500).json({ error: 'Failed to process password reset request' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', resetPasswordLimiter, async (req, res) => {
  try {
    const { token, new_password } = req.body || {};
    if (!token || !new_password) return res.status(400).json({ error: 'Token and new_password required' });
    if (String(new_password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const record = await db.findOne('password_reset_tokens', 'token', token);
    if (!record || record.used || new Date(record.expires_at) <= new Date()) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const user = await db.getById('users', db.normalizeId(record.user_id));
    if (!user) return res.status(400).json({ error: 'Invalid or expired token' });

    const hash = await bcrypt.hash(new_password, 10);
    const nextVersion = (user.token_version || 0) + 1;

    await db.update('users', record.user_id, { password_hash: hash, token_version: nextVersion });
    await db.update('password_reset_tokens', record.id, { used: 1 });
    await db.removeByField('user_sessions', 'user_id', db.normalizeId(record.user_id));

    res.clearCookie('refreshToken');
    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

module.exports = router;
