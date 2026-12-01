/**
 * Audit trail (SRS F7).
 *   recordAudit() -> appends one AuditLog entry. Never throws: a failed audit write
 *                    must not undo or block the change the user just made.
 *   changes()     -> { before, after } holding only the fields that actually changed.
 */
const AuditLog = require("../models/AuditLog");

// Never stored in the audit trail
const SKIP_FIELDS = ["_id", "__v", "createdAt", "updatedAt", "password"];

const plain = (doc) => {
  if (!doc) return {};
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return JSON.parse(JSON.stringify(obj));
};

// Populated references ({ _id, flightNumber, ... }) are compared by id
const comparable = (v) => (v && typeof v === "object" && !Array.isArray(v) && v._id ? String(v._id) : v);

const changes = (beforeDoc, afterDoc, onlyFields = null) => {
  const b = plain(beforeDoc);
  const a = plain(afterDoc);
  const keys = onlyFields || [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const before = {};
  const after = {};
  for (const key of keys) {
    if (SKIP_FIELDS.includes(key)) continue;
    const bv = comparable(b[key]);
    const av = comparable(a[key]);
    if (JSON.stringify(bv ?? null) !== JSON.stringify(av ?? null)) {
      before[key] = bv ?? null;
      after[key] = av ?? null;
    }
  }
  return { before, after, changed: Object.keys(after).length > 0 };
};

const recordAudit = async ({ user, action, entityType, entityId, correlationId, before = null, after = null, note = "" }) => {
  try {
    return await AuditLog.create({
      actor: user?.id || null,
      actorName: user?.name || "System",
      actorRole: user?.role || null,
      department: user?.department || null,
      action,
      entityType,
      entityId,
      correlationId: correlationId || `${entityType}:${entityId}`,
      before,
      after,
      note: String(note || "").slice(0, 300),
    });
  } catch (error) {
    console.error(`Audit write failed (${action}):`, error.message);
    return null;
  }
};

module.exports = { recordAudit, changes };