const { v4: uuidv4 } = require('uuid');
const defaultDb = require('../db');
const { nowIso } = require('./dateUtils');
const { recordAuditLog } = require('./auditLogger');

const ORG_ROLES = {
  organization_owner: {
    key: 'organization_owner',
    label: 'Organization Owner',
    description: 'Full administrative control over organization, billing, team, facilities, and all sustainability data.',
    permissions: ['read', 'write', 'manage_team', 'manage_facilities', 'manage_goals', 'export_data', 'delete_data'],
    facility_scoped: false,
  },
  sustainability_manager: {
    key: 'sustainability_manager',
    label: 'Sustainability Manager',
    description: 'Manages carbon goals, projects, AI recommendations, facilities, and reports across the organization.',
    permissions: ['read', 'write', 'manage_facilities', 'manage_goals', 'export_data'],
    facility_scoped: false,
  },
  facility_manager: {
    key: 'facility_manager',
    label: 'Facility Manager',
    description: 'Reads and writes emission records, devices, and projects only for assigned facilities.',
    permissions: ['read', 'write', 'export_data'],
    facility_scoped: true,
  },
  analyst: {
    key: 'analyst',
    label: 'Analyst',
    description: 'Logs emissions, runs analytics, what-if simulations, and exports reports.',
    permissions: ['read', 'write', 'export_data'],
    facility_scoped: false,
  },
  viewer: {
    key: 'viewer',
    label: 'Viewer',
    description: 'Read-only access to dashboards, reports, and sustainability insights.',
    permissions: ['read'],
    facility_scoped: false,
  },
};

function isValidRole(role) {
  return Boolean(role && Object.prototype.hasOwnProperty.call(ORG_ROLES, role));
}

function hasPermission(role, permission, facilityId = null, assignedFacilityIds = []) {
  const def = ORG_ROLES[role];
  if (!def) return false;
  if (!def.permissions.includes(permission)) return false;
  if (def.facility_scoped && facilityId !== null && facilityId !== undefined) {
    const allowed = new Set((assignedFacilityIds || []).map((id) => String(id)));
    return allowed.has(String(facilityId));
  }
  return true;
}

async function listTeamAndInvitations(ownerUserId, database = defaultDb) {
  const uid = database.normalizeId(ownerUserId);
  const [org, members, invitations] = await Promise.all([
    database.findOne('organizations', 'user_id', uid),
    database.findMany('team_members', 'owner_user_id', uid),
    database.findMany('team_invitations', 'owner_user_id', uid),
  ]);

  let facilities = [];
  if (org) {
    facilities = await database.findMany('facilities', 'org_id', org.id);
  }

  return {
    roles: Object.values(ORG_ROLES),
    facilities,
    members: members.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))),
    invitations: invitations.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))),
  };
}

async function createInvitation(ownerUserId, input = {}, database = defaultDb) {
  const uid = database.normalizeId(ownerUserId);
  const email = String(input.email || '').trim().toLowerCase();
  const name = String(input.name || '').trim();
  const role = String(input.role || 'viewer').trim();

  if (!email || !name) {
    const err = new Error('name and email are required');
    err.statusCode = 400;
    throw err;
  }
  if (!isValidRole(role)) {
    const err = new Error(`Invalid role. Allowed: ${Object.keys(ORG_ROLES).join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const facilityIds = Array.isArray(input.facility_ids)
    ? input.facility_ids.map((id) => database.normalizeId(id))
    : [];

  const now = nowIso();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  return database.insert('team_invitations', {
    owner_user_id: uid,
    name,
    email,
    role,
    facility_ids: facilityIds,
    invite_token: uuidv4(),
    status: 'pending',
    expires_at: expiresAt,
    created_at: now,
  });
}

async function acceptInvitation(token, database = defaultDb) {
  const inv = await database.findOne('team_invitations', 'invite_token', token);
  if (!inv || inv.status !== 'pending') {
    const err = new Error('Invitation not found or already processed');
    err.statusCode = 404;
    throw err;
  }
  if (new Date(inv.expires_at) <= new Date()) {
    const err = new Error('Invitation has expired');
    err.statusCode = 400;
    throw err;
  }

  const now = nowIso();
  await database.update('team_invitations', inv.id, { status: 'accepted', accepted_at: now });

  const member = await database.insert('team_members', {
    owner_user_id: inv.owner_user_id,
    name: inv.name,
    email: inv.email,
    role: inv.role,
    facility_ids: inv.facility_ids || [],
    status: 'active',
    created_at: now,
    updated_at: now,
  });

  return { invitation_id: inv.id, member };
}

async function updateTeamMember(ownerUserId, memberId, patch = {}, database = defaultDb) {
  const uid = database.normalizeId(ownerUserId);
  const mid = database.normalizeId(memberId);
  const existing = await database.getById('team_members', mid);

  if (!existing || database.normalizeId(existing.owner_user_id) !== uid) {
    const err = new Error('Team member not found');
    err.statusCode = 404;
    throw err;
  }

  const updates = { updated_at: nowIso() };
  if (patch.role !== undefined) {
    if (!isValidRole(patch.role)) {
      const err = new Error('Invalid role');
      err.statusCode = 400;
      throw err;
    }
    updates.role = patch.role;
  }
  if (patch.facility_ids !== undefined) {
    updates.facility_ids = Array.isArray(patch.facility_ids)
      ? patch.facility_ids.map((id) => database.normalizeId(id))
      : [];
  }
  if (patch.status !== undefined) {
    updates.status = patch.status;
  }

  const updated = await database.update('team_members', mid, updates);
  await recordAuditLog(uid, 'team_member', mid, 'update_permissions', updates, database);
  return updated;
}

async function removeTeamMemberOrInvite(ownerUserId, id, kind = 'member', database = defaultDb) {
  const uid = database.normalizeId(ownerUserId);
  const targetId = database.normalizeId(id);
  const collection = kind === 'invitation' ? 'team_invitations' : 'team_members';
  const existing = await database.getById(collection, targetId);
  if (!existing || database.normalizeId(existing.owner_user_id) !== uid) {
    const err = new Error('Record not found');
    err.statusCode = 404;
    throw err;
  }
  return database.remove(collection, targetId);
}

module.exports = {
  ORG_ROLES,
  isValidRole,
  hasPermission,
  listTeamAndInvitations,
  createInvitation,
  acceptInvitation,
  updateTeamMember,
  removeTeamMemberOrInvite,
};
