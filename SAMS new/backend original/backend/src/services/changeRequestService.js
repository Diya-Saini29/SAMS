/**
 * Approval workflow helpers (SRS F6).
 *   flightChange()          -> which flight fields change, and is it sensitive?
 *   createChangeRequest()   -> stores a Pending request + alerts the approvers (FR-6.2)
 *   recordUrgentChange()    -> stores an "Urgent-applied" request for later review (FR-6.4)
 */
const ChangeRequest = require("../models/ChangeRequest");
const { emitEvent } = require("./eventService");
const { recordAudit } = require("./auditService");
const { FLIGHT_FIELDS } = require("./applyChanges");
const { CHANGE_TYPES, RESCHEDULE_THRESHOLD_MINUTES, APPROVAL_DUE_MINUTES, approverKeys } = require("../config/approvals");

const DATE_FIELDS = ["departureTime", "arrivalTime", "scheduledTime"];
const same = (key, a, b) =>
  DATE_FIELDS.includes(key) ? new Date(a).getTime() === new Date(b).getTime() : String(a ?? "") === String(b ?? "");

const hhmm = (d) =>
  new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

// Readable "status: Boarding → Cancelled" for alerts
const describe = (current, changes) =>
  Object.keys(changes)
    .map((k) => {
      const show = (v) => (v == null || v === "" ? "—" : DATE_FIELDS.includes(k) ? hhmm(v) : String(v));
      return `${k}: ${show(current[k])} → ${show(changes[k])}`;
    })
    .join(", ");

/**
 * Compares a flight with the submitted body.
 * Returns { type, changes, current, summary } — type is null for routine changes.
 */
const flightChange = (before, body) => {
  const changes = {};
  const current = {};
  for (const key of FLIGHT_FIELDS) {
    if (key in body && !same(key, before[key], body[key])) {
      changes[key] = body[key];
      current[key] = before[key] ?? null;
    }
  }

  let type = null;
  let summary = "";
  if (changes.status === "Cancelled" && before.status !== "Cancelled") {
    type = "FLIGHT_CANCEL";
    summary = `Cancel ${before.flightNumber}`;
  } else if ("departureTime" in changes) {
    const minutes = Math.abs(new Date(changes.departureTime) - new Date(before.departureTime)) / 60000;
    if (minutes > RESCHEDULE_THRESHOLD_MINUTES) {
      type = "FLIGHT_RESCHEDULE";
      summary = `Move ${before.flightNumber} departure ${hhmm(before.departureTime)} → ${hhmm(changes.departureTime)}`;
    }
  }
  return { type, changes, current, summary };
};

const versionOf = (doc) => (doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null);

const baseRequest = ({ type, entityType, entity, correlationId, summary, changes, current, user }) => ({
  type,
  entityType,
  entityId: entity._id,
  correlationId: correlationId || `${entityType}:${entity._id}`,
  summary,
  changes,
  current,
  baseVersion: versionOf(entity),
  requester: user.id,
  requesterName: user.name,
  requesterRole: user.role,
  department: user.department || null,
});

/**
 * Stores a Pending change request and notifies the approvers.
 * Returns { ok: true, data } or { ok: false, status, message }.
 */
const createChangeRequest = async (input) => {
  const { type, entity, user } = input;
  if (await ChangeRequest.exists({ entityId: entity._id, status: "Pending" })) {
    return { ok: false, status: 409, message: "A change for this record is already waiting for approval" };
  }

  const cr = await ChangeRequest.create({
    ...baseRequest(input),
    status: "Pending",
    dueAt: new Date(Date.now() + APPROVAL_DUE_MINUTES * 60000),
  });

  await recordAudit({
    user,
    action: "CHANGE_REQUESTED",
    entityType: input.entityType,
    entityId: entity._id,
    correlationId: cr.correlationId,
    before: input.current,
    after: input.changes,
    note: cr.summary,
  });

  await emitEvent({
    eventType: "CHANGE_REQUESTED",
    entityType: "ChangeRequest",
    entityId: cr._id,
    actor: user.id,
    department: user.department,
    correlationId: cr.correlationId,
    payload: {
      summary: cr.summary,
      requesterName: user.name,
      details: describe(input.current || {}, input.changes || {}),
      recipients: approverKeys(type),
    },
  });

  return { ok: true, data: cr };
};

// Urgent path: the change is already applied; Central Admin must review it afterwards
const recordUrgentChange = async (input) => {
  const { user, reason } = input;
  const cr = await ChangeRequest.create({
    ...baseRequest(input),
    status: "Urgent-applied",
    urgentReason: reason,
    decidedAt: new Date(),
  });

  await recordAudit({
    user,
    action: "CHANGE_URGENT_APPLIED",
    entityType: input.entityType,
    entityId: input.entity._id,
    correlationId: cr.correlationId,
    before: input.current,
    after: input.changes,
    note: `${cr.summary} — ${reason}`,
  });

  await emitEvent({
    eventType: "CHANGE_URGENT_APPLIED",
    entityType: "ChangeRequest",
    entityId: cr._id,
    actor: user.id,
    department: user.department,
    correlationId: cr.correlationId,
    payload: { summary: cr.summary, requesterName: user.name, reason, recipients: ["role:central_admin"] },
  });
  return cr;
};

module.exports = { flightChange, createChangeRequest, recordUrgentChange, describe, versionOf, CHANGE_TYPES };