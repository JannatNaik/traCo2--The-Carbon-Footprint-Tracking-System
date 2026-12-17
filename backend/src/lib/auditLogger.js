const defaultDb = require('../db');
const { nowIso } = require('./dateUtils');

/**
 * Records an immutable audit log entry for important organization changes.
 */
async function recordAuditLog(userId, entityType, entityId, action, details = {}, database = defaultDb) {
  const uid = database.normalizeId(userId);
  return database.insert('platform_audit_logs', {
    user_id: uid,
    entity_type: entityType,
    entity_id: entityId ?? null,
    action,
    details: JSON.stringify(details || {}),
    created_at: nowIso(),
  });
}

module.exports = { recordAuditLog };
