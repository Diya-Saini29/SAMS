/**
 * The ONE place where flight / transport / user changes are written.
 * Used by direct (routine) updates AND by approved change requests, so an approved
 * request goes through exactly the same validation, audit and events (SRS FR-6.6).
 * Each function returns { ok: true, data } or { ok: false, status, message }.
 */
const Flight = require("../models/Flight");
const Luggage = require("../models/Luggage");
const Transportation = require("../models/Transportation");
const User = require("../models/User");
const { emitEvent } = require("./eventService");
const { recordAudit, changes: diffOf } = require("./auditService");
const { ROLE_VALUES, DEPARTMENT_ROLES, normalizeRole } = require("../config/roles");
const { DEPARTMENT_CODES } = require("../config/departments");

const FLIGHT_FIELDS = ["flightNumber", "airline", "origin", "destination", "departureTime", "arrivalTime", "gate", "status"];
const TRANSPORT_FIELDS = ["vehicleNumber", "vehicleType", "driverName", "route", "flight", "scheduledTime", "status"];
const USER_FIELDS = ["name", "email", "role", "department", "active"];

const ok = (data) => ({ ok: true, data });
const fail = (status, message) => ({ ok: false, status, message });

// Checks role + department combination. Returns an error message or null.
const validateRoleAndDepartment = (role, department) => {
  if (!ROLE_VALUES.includes(role)) return "Invalid role";
  if (DEPARTMENT_ROLES.includes(role)) {
    if (!department) return "Department is required for staff and supervisors";
    if (!DEPARTMENT_CODES.includes(department)) return "Invalid department";
  }
  return null;
};

// Which events a flight change should raise (SRS Table 3.8)
const flightEvents = (before, after) => {
  const events = [];
  if (after.status !== before.status && after.status === "Delayed") events.push("FLIGHT_DELAYED");
  if (after.status !== before.status && after.status === "Cancelled") events.push("FLIGHT_CANCELLED");
  if ((after.gate || null) !== (before.gate || null) && after.status !== "Cancelled") events.push("GATE_CHANGED");
  return events;
};

// ---------- Flights ----------
const applyFlightUpdate = async ({ flightId, updates, user, note = "" }) => {
  const before = await Flight.findById(flightId);
  if (!before) return fail(404, "Flight not found");

  const flight = await Flight.findByIdAndUpdate(flightId, updates, { new: true, runValidators: true });
  if (!flight) return fail(404, "Flight not found");

  const diff = diffOf(before, flight, FLIGHT_FIELDS);
  if (diff.changed) {
    await recordAudit({ user, action: "FLIGHT_UPDATED", entityType: "Flight", entityId: flight._id, before: diff.before, after: diff.after, note });
  }

  for (const eventType of flightEvents(before, flight)) {
    await emitEvent({
      eventType,
      entityType: "Flight",
      entityId: flight._id,
      actor: user?.id,
      department: user?.department,
      correlationId: `Flight:${flight._id}`,
      payload: {
        flightId: flight._id,
        flightNumber: flight.flightNumber,
        departureTime: flight.departureTime,
        oldGate: before.gate,
        newGate: flight.gate,
      },
    });
  }
  return ok(flight);
};

const applyFlightDelete = async ({ flightId, user, note = "" }) => {
  // Don't leave luggage / transport pointing at a deleted flight (SRS 4.5)
  const [bags, rides] = await Promise.all([
    Luggage.countDocuments({ flight: flightId }),
    Transportation.countDocuments({ flight: flightId }),
  ]);
  if (bags || rides) {
    return fail(409, `Cannot delete: ${bags} luggage and ${rides} transport record(s) are linked to this flight. Mark it Cancelled instead.`);
  }
  const flight = await Flight.findByIdAndDelete(flightId);
  if (!flight) return fail(404, "Flight not found");
  await recordAudit({ user, action: "FLIGHT_DELETED", entityType: "Flight", entityId: flight._id, before: diffOf(flight, {}, FLIGHT_FIELDS).before, note });
  return ok(flight);
};

// ---------- Transport ----------
const applyTransportDelete = async ({ transportId, user, note = "" }) => {
  const transportation = await Transportation.findByIdAndDelete(transportId);
  if (!transportation) return fail(404, "Transportation record not found");
  await recordAudit({
    user,
    action: "TRANSPORT_DELETED",
    entityType: "Transportation",
    entityId: transportation._id,
    before: diffOf(transportation, {}, TRANSPORT_FIELDS).before,
    note,
  });
  return ok(transportation);
};

// ---------- Users ----------
const applyUserRoleChange = async ({ userId, role, department, user, note = "" }) => {
  const target = await User.findById(userId);
  if (!target) return fail(404, "User not found");
  const nextDept = DEPARTMENT_ROLES.includes(role) ? department || null : null;
  const invalid = validateRoleAndDepartment(role, nextDept);
  if (invalid) return fail(400, invalid);

  const before = normalizeRole(target);
  target.role = role;
  target.department = nextDept;
  await target.save();

  await recordAudit({
    user,
    action: "USER_UPDATED",
    entityType: "User",
    entityId: target._id,
    before,
    after: { role, department: nextDept },
    note,
  });
  return ok(target);
};

module.exports = {
  FLIGHT_FIELDS,
  TRANSPORT_FIELDS,
  USER_FIELDS,
  validateRoleAndDepartment,
  flightEvents,
  applyFlightUpdate,
  applyFlightDelete,
  applyTransportDelete,
  applyUserRoleChange,
};