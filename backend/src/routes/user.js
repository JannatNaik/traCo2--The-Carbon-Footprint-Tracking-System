const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { uploadAvatar, uploadLogo } = require('../middleware/upload');
const { validateUploadedFile } = require('../lib/fileValidator');
const { storeUploadedFile } = require('../lib/objectStorage');
const { nowIso } = require('../lib/dateUtils');

const router = express.Router();

const DEFAULT_NOTIFICATIONS = {
  high_emission_alerts: true,
  device_offline_alerts: true,
  monthly_reports: true,
  ai_recommendations: true,
  leaderboard_updates: true,
  newsletter_subscriptions: false,
};

const DEFAULT_SUSTAINABILITY_PREFS = {
  emission_calculation_preference: 'location_based',
  emission_factor_region: 'India_CEA',
  scope_configuration: { scope_1: true, scope_2: true, scope_3: true },
};

const ALLOWED_TEAM_ROLES = new Set(['admin', 'sustainability_manager', 'analyst', 'viewer']);

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    designation: user.designation || '',
    profile_pic_url: user.profile_pic_url || null,
    created_at: user.created_at,
  };
}

// GET /api/user/profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const user = await db.getById('users', uid);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const profile = await db.getByKey('user_profile', uid);
    res.json({ ...sanitizeUser(user), profile: profile || {} });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// PUT /api/user/profile
router.put('/profile', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const {
      name,
      vehicle_type,
      fuel_type,
      vehicle_mileage_kmpl,
      electricity_meter_type,
      kwh_per_unit,
      diet_type,
      location,
    } = req.body;

    if (name) {
      await db.update('users', uid, { name });
    }

    await db.upsertByKey('user_profile', uid, {
      user_id: uid,
      vehicle_type: vehicle_type ?? null,
      fuel_type: fuel_type ?? null,
      vehicle_mileage_kmpl: vehicle_mileage_kmpl ?? null,
      electricity_meter_type: electricity_meter_type ?? null,
      kwh_per_unit: kwh_per_unit ?? 1.0,
      diet_type: diet_type ?? null,
      location: location ?? null,
    });

    const user = await db.getById('users', uid);
    const profile = await db.getByKey('user_profile', uid);
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      profile_pic_url: user.profile_pic_url || null,
      profile: profile || {},
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// POST /api/user/profile/avatar
router.post('/profile/avatar', verifyToken, (req, res) => {
  uploadAvatar.single('avatar')(req, res, async (uploadErr) => {
    try {
      if (uploadErr) return res.status(400).json({ error: uploadErr.message || 'Avatar upload failed' });
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      const { ext, mimeType } = validateUploadedFile(req.file, 'image');
      const uid = db.normalizeId(req.user.id);
      const stored = await storeUploadedFile({
        folder: 'avatars',
        filename: `user_${uid}_${Date.now()}${ext}`,
        buffer: req.file.buffer,
        mimeType,
      });
      await db.update('users', uid, { profile_pic_url: stored.public_url });
      res.json({ profile_pic_url: stored.public_url });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message || 'Avatar upload failed' });
    }
  });
});

// ── MODULE 10: FULL PROFILE & SETTINGS ───────────────────────────────────────

// GET /api/user/settings
router.get('/settings', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const [user, profile, org, devices, userSettings, sessions, teamMembers, deletionReq] = await Promise.all([
      db.getById('users', uid),
      db.getByKey('user_profile', uid),
      db.findOne('organizations', 'user_id', uid),
      db.findMany('devices', 'user_id', uid),
      db.getByKey('user_settings', uid),
      db.findMany('user_sessions', 'user_id', uid),
      db.findMany('team_members', 'owner_user_id', uid),
      db.findOne('deletion_requests', 'user_id', uid),
    ]);

    if (!user) return res.status(404).json({ error: 'User not found' });

    let facilities = [];
    let sustainabilityProfile = null;
    if (org) {
      const [facs, sp] = await Promise.all([
        db.findMany('facilities', 'org_id', org.id),
        db.findOne('sustainability_profiles', 'org_id', org.id),
      ]);
      facilities = facs;
      sustainabilityProfile = sp;
    }

    const activeSessions = sessions.length > 0
      ? sessions
      : [{
          id: 'current',
          user_id: uid,
          device: req.headers['user-agent'] || 'Current Browser Session',
          last_active_at: nowIso(),
          is_current: true,
        }];

    res.json({
      personal: {
        ...sanitizeUser(user),
        location: profile?.location || '',
      },
      sessions: activeSessions,
      organization: org || null,
      facilities,
      team_members: teamMembers,
      devices,
      meter_and_vehicle: {
        electricity_meter_type: profile?.electricity_meter_type || '',
        kwh_per_unit: profile?.kwh_per_unit ?? 1.0,
        vehicle_type: profile?.vehicle_type || '',
        fuel_type: profile?.fuel_type || '',
        vehicle_mileage_kmpl: profile?.vehicle_mileage_kmpl ?? '',
        diet_type: profile?.diet_type || '',
      },
      sustainability: {
        baseline_year: sustainabilityProfile?.baseline_year ?? userSettings?.baseline_year ?? null,
        annual_reduction_target: sustainabilityProfile?.carbon_reduction_target ?? userSettings?.annual_reduction_target ?? '',
        reporting_preferences: sustainabilityProfile?.reporting_preferences ?? userSettings?.reporting_preferences ?? '[]',
        emission_calculation_preference: userSettings?.emission_calculation_preference || DEFAULT_SUSTAINABILITY_PREFS.emission_calculation_preference,
        emission_factor_region: userSettings?.emission_factor_region || DEFAULT_SUSTAINABILITY_PREFS.emission_factor_region,
        scope_configuration: userSettings?.scope_configuration || DEFAULT_SUSTAINABILITY_PREFS.scope_configuration,
      },
      notifications: {
        ...DEFAULT_NOTIFICATIONS,
        ...(userSettings?.notifications || {}),
      },
      privacy: {
        deletion_request: deletionReq || null,
      },
    });
  } catch (err) {
    console.error('Load settings error:', err);
    res.status(500).json({ error: 'Failed to load user settings' });
  }
});

// PUT /api/user/settings/personal
router.put('/settings/personal', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const { name, email, phone, designation, location } = req.body || {};

    const patch = {};
    if (name !== undefined && String(name).trim()) patch.name = String(name).trim();
    if (email !== undefined && String(email).trim()) patch.email = String(email).trim();
    if (phone !== undefined) patch.phone = String(phone).trim();
    if (designation !== undefined) patch.designation = String(designation).trim();

    if (Object.keys(patch).length > 0) {
      await db.update('users', uid, patch);
    }
    if (location !== undefined) {
      await db.upsertByKey('user_profile', uid, { user_id: uid, location: String(location).trim() });
    }

    const user = await db.getById('users', uid);
    const profile = await db.getByKey('user_profile', uid);
    res.json({ personal: { ...sanitizeUser(user), location: profile?.location || '' } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update personal settings' });
  }
});

// POST /api/user/change-password
router.post('/change-password', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'current_password and new_password are required' });
    }
    if (String(new_password).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    const user = await db.getById('users', uid);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const valid = await bcrypt.compare(current_password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

    const hash = await bcrypt.hash(new_password, 10);
    await db.update('users', uid, { password_hash: hash });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// DELETE /api/user/sessions/:id
router.delete('/sessions/:id', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const sid = db.normalizeId(req.params.id);
    const existing = await db.getById('user_sessions', sid);
    if (!existing || db.normalizeId(existing.user_id) !== uid) {
      return res.status(404).json({ error: 'Session not found' });
    }
    await db.remove('user_sessions', sid);
    res.json({ revoked: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to revoke session' });
  }
});

// PUT /api/user/settings/organization
router.put('/settings/organization', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const body = req.body || {};
    let org = await db.findOne('organizations', 'user_id', uid);
    const now = nowIso();

    if (org) {
      const orgPatch = { updated_at: now };
      for (const f of ['name', 'type', 'industry_sector', 'website', 'country', 'state', 'city', 'business_address', 'registration_number']) {
        if (body[f] !== undefined) orgPatch[f] = body[f];
      }
      org = await db.update('organizations', org.id, orgPatch);
    } else if (body.name) {
      org = await db.insert('organizations', {
        user_id: uid,
        name: String(body.name).trim(),
        type: body.type || 'Enterprise',
        industry_sector: body.industry_sector || 'General',
        website: body.website || '',
        country: body.country || '',
        state: body.state || '',
        city: body.city || '',
        business_address: body.business_address || '',
        registration_number: body.registration_number || '',
        created_at: now,
        updated_at: now,
      });
    }

    const profilePatch = { user_id: uid };
    for (const f of ['electricity_meter_type', 'kwh_per_unit', 'vehicle_type', 'fuel_type', 'vehicle_mileage_kmpl']) {
      if (body[f] !== undefined) profilePatch[f] = body[f];
    }
    const profile = await db.upsertByKey('user_profile', uid, profilePatch);

    res.json({ organization: org, meter_and_vehicle: profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update organization settings' });
  }
});

// POST /api/user/organization/logo
router.post('/organization/logo', verifyToken, (req, res) => {
  uploadLogo.single('logo')(req, res, async (uploadErr) => {
    try {
      if (uploadErr) return res.status(400).json({ error: uploadErr.message || 'Logo upload failed' });
      if (!req.file) return res.status(400).json({ error: 'Logo file required' });
      const { ext, mimeType } = validateUploadedFile(req.file, 'image');
      const uid = db.normalizeId(req.user.id);
      const org = await db.findOne('organizations', 'user_id', uid);
      if (!org) return res.status(404).json({ error: 'Organization not found' });
      const stored = await storeUploadedFile({
        folder: 'logos',
        filename: `logo_${org.id}_${Date.now()}${ext}`,
        buffer: req.file.buffer,
        mimeType,
      });
      await db.update('organizations', org.id, { logo_url: stored.public_url, updated_at: nowIso() });
      res.json({ logo_url: stored.public_url });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message || 'Logo upload failed' });
    }
  });
});

// POST /api/user/facilities & DELETE /api/user/facilities/:id
router.post('/facilities', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const org = await db.findOne('organizations', 'user_id', uid);
    if (!org) return res.status(404).json({ error: 'Organization not found' });
    const { name, type, location, city, state, country } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Facility name is required' });
    const now = nowIso();
    const fac = await db.insert('facilities', {
      org_id: org.id,
      name: String(name).trim(),
      type: type || 'Office',
      location: location || '',
      city: city || '',
      state: state || '',
      country: country || '',
      is_active: 1,
      created_at: now,
      updated_at: now,
    });
    res.status(201).json({ facility: fac });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add facility' });
  }
});

router.delete('/facilities/:id', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const org = await db.findOne('organizations', 'user_id', uid);
    const fid = db.normalizeId(req.params.id);
    const fac = await db.getById('facilities', fid);
    if (!org || !fac || db.normalizeId(fac.org_id) !== db.normalizeId(org.id)) {
      return res.status(404).json({ error: 'Facility not found' });
    }
    await db.remove('facilities', fid);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete facility' });
  }
});

// Team members & Role management
router.post('/team', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const { name, email, role = 'analyst' } = req.body || {};
    if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
    const normRole = ALLOWED_TEAM_ROLES.has(role) ? role : 'analyst';
    const member = await db.insert('team_members', {
      owner_user_id: uid,
      name: String(name).trim(),
      email: String(email).trim(),
      role: normRole,
      status: 'active',
      created_at: nowIso(),
    });
    res.status(201).json({ member });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add team member' });
  }
});

router.patch('/team/:id/role', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const mid = db.normalizeId(req.params.id);
    const existing = await db.getById('team_members', mid);
    if (!existing || db.normalizeId(existing.owner_user_id) !== uid) {
      return res.status(404).json({ error: 'Team member not found' });
    }
    const { role } = req.body || {};
    if (!ALLOWED_TEAM_ROLES.has(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const updated = await db.update('team_members', mid, { role });
    res.json({ member: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update role' });
  }
});

router.delete('/team/:id', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const mid = db.normalizeId(req.params.id);
    const existing = await db.getById('team_members', mid);
    if (!existing || db.normalizeId(existing.owner_user_id) !== uid) {
      return res.status(404).json({ error: 'Team member not found' });
    }
    await db.remove('team_members', mid);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove team member' });
  }
});

// PUT /api/user/settings/sustainability
router.put('/settings/sustainability', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const body = req.body || {};
    const existing = (await db.getByKey('user_settings', uid)) || {};
    const now = nowIso();

    const updated = await db.upsertByKey('user_settings', uid, {
      user_id: uid,
      baseline_year: body.baseline_year !== undefined ? (body.baseline_year ? parseInt(body.baseline_year, 10) : null) : existing.baseline_year ?? null,
      annual_reduction_target: body.annual_reduction_target !== undefined ? body.annual_reduction_target : existing.annual_reduction_target ?? '',
      reporting_preferences: body.reporting_preferences !== undefined ? body.reporting_preferences : existing.reporting_preferences ?? '[]',
      emission_calculation_preference: body.emission_calculation_preference || existing.emission_calculation_preference || DEFAULT_SUSTAINABILITY_PREFS.emission_calculation_preference,
      emission_factor_region: body.emission_factor_region || existing.emission_factor_region || DEFAULT_SUSTAINABILITY_PREFS.emission_factor_region,
      scope_configuration: body.scope_configuration || existing.scope_configuration || DEFAULT_SUSTAINABILITY_PREFS.scope_configuration,
      updated_at: now,
    });

    const org = await db.findOne('organizations', 'user_id', uid);
    if (org) {
      const sp = await db.findOne('sustainability_profiles', 'org_id', org.id);
      if (sp) {
        await db.update('sustainability_profiles', sp.id, {
          baseline_year: updated.baseline_year ?? sp.baseline_year,
          carbon_reduction_target: updated.annual_reduction_target || sp.carbon_reduction_target,
          reporting_preferences: updated.reporting_preferences || sp.reporting_preferences,
          updated_at: now,
        });
      }
    }

    res.json({ sustainability: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update sustainability settings' });
  }
});

// PUT /api/user/settings/notifications
router.put('/settings/notifications', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const existing = (await db.getByKey('user_settings', uid)) || {};
    const nextNotifs = {
      ...DEFAULT_NOTIFICATIONS,
      ...(existing.notifications || {}),
      ...(req.body || {}),
    };
    await db.upsertByKey('user_settings', uid, {
      user_id: uid,
      notifications: nextNotifs,
      updated_at: nowIso(),
    });
    res.json({ notifications: nextNotifs });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notification settings' });
  }
});

// GET /api/user/export-data — Privacy: Download organization data
router.get('/export-data', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const [user, profile, org, records, projects, goals, settings] = await Promise.all([
      db.getById('users', uid),
      db.getByKey('user_profile', uid),
      db.findOne('organizations', 'user_id', uid),
      db.findMany('emission_records', 'user_id', uid),
      db.findMany('sustainability_projects', 'user_id', uid),
      db.getByKey('carbon_goals', uid),
      db.getByKey('user_settings', uid),
    ]);

    res.json({
      exported_at: nowIso(),
      user: sanitizeUser(user),
      profile: profile || {},
      organization: org || null,
      carbon_goals: goals || null,
      sustainability_projects: projects,
      emission_records: records,
      settings: settings || {},
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to export organization data' });
  }
});

// GET /api/user/audit-history
router.get('/audit-history', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const [emissionLogs, platformLogs] = await Promise.all([
      db.findMany('emission_audit_log', 'user_id', uid),
      db.findMany('platform_audit_logs', 'user_id', uid),
    ]);
    const combined = [
      ...emissionLogs.map((l) => ({ ...l, entity_type: 'emission_record' })),
      ...platformLogs,
    ].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    res.json({ audit_history: combined.slice(0, 50) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch audit history' });
  }
});

// POST /api/user/deletion-request
router.post('/deletion-request', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const { reason } = req.body || {};
    const record = await db.setByKey('deletion_requests', uid, {
      user_id: uid,
      reason: reason ? String(reason).trim() : 'User requested account deletion',
      status: 'pending_review',
      requested_at: nowIso(),
    });
    res.status(201).json({ deletion_request: record });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit deletion request' });
  }
});

module.exports = router;
