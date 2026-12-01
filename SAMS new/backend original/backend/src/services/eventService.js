/**
 * Event engine (SRS F5).
 *   emitEvent()      -> stores an OperationalEvent, then processes it
 *   processEvent()   -> applies impact rules: notifications + action items (idempotent)
 *   reprocessPending -> recovery job for events whose processing failed (SRS FR-5.7)
 */
const OperationalEvent = require("../models/OperationalEvent");
const ImpactRule = require("../models/ImpactRule");
const Notification = require("../models/Notification");
const ActionItem = require("../models/ActionItem");
const PassengerJourney = require("../models/PassengerJourney");
const { DEFAULT_IMPACT_RULES, SEVERITY_ORDER } = require("../config/impactRules");
const { DEPARTMENT_ROLES } = require("../config/roles");

const hhmm = (d) =>
  d ? new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";

// ---------- message templates ----------
// Staff see operational details; passengers get short personal messages (no internal data).
const staffMessage = (type, p) => {
  switch (type) {
    case "BAGGAGE_ISSUE_REPORTED":
      return { level: ["High", "Critical"].includes(p.severity) ? "danger" : "warn", title: `Baggage issue on ${p.flightNumber} (${p.severity})`, message: `${p.tag ? `Bag ${p.tag}: ` : ""}${p.description || "Issue reported"}` };
    case "BAGGAGE_ISSUE_RESOLVED":
      return { level: "info", title: `Baggage issue resolved on ${p.flightNumber}`, message: p.resolution || "Marked resolved by Baggage Handling" };
    case "FLIGHT_DELAYED":
      return { level: "warn", title: `${p.flightNumber} delayed`, message: p.departureTime ? `Departure now ${hhmm(p.departureTime)}` : "Flight status changed to Delayed" };
    case "GATE_CHANGED":
      return { level: "warn", title: `Gate change: ${p.flightNumber}`, message: `Gate ${p.oldGate || "—"} → ${p.newGate || "—"}` };
    case "FLIGHT_CANCELLED":
      return { level: "danger", title: `${p.flightNumber} cancelled`, message: "Flight status changed to Cancelled" };
    case "TRANSPORT_DISRUPTED":
      return { level: "warn", title: `Transport disrupted${p.flightNumber ? ` for ${p.flightNumber}` : ""}`, message: `${p.vehicleType || "Service"} on ${p.route || "route"} cancelled` };
    // Approvals (SRS F6)
    case "CHANGE_REQUESTED":
      return { level: "warn", title: `Approval needed: ${p.summary}`, message: `Requested by ${p.requesterName || "staff"}${p.details ? ` — ${p.details}` : ""}` };
    case "CHANGE_APPROVED":
      return { level: "info", title: `Approved: ${p.summary}`, message: `Approved by ${p.reviewerName || "reviewer"} and applied` };
    case "CHANGE_REJECTED":
      return { level: "warn", title: `Rejected: ${p.summary}`, message: `${p.reviewerName || "Reviewer"}: ${p.reason || "no reason given"}` };
    case "CHANGE_URGENT_APPLIED":
      return { level: "danger", title: `Urgent change applied: ${p.summary}`, message: `By ${p.requesterName || "supervisor"} — review needed. Reason: ${p.reason || "—"}` };
    case "CHANGE_POST_REVIEWED":
      return { level: "info", title: `Urgent change reviewed: ${p.summary}`, message: `Reviewed by ${p.reviewerName || "admin"}${p.note ? ` — ${p.note}` : ""}` };
    // Overdue escalation (SRS F8)
    case "TASK_OVERDUE":
      return { level: "danger", title: `Overdue task: ${p.title}`, message: `${p.department || "Department"} task was due ${hhmm(p.dueAt)} and is not resolved` };
    case "TASK_ESCALATED":
      return { level: "danger", title: `Escalated: ${p.title}`, message: `${p.department || "Department"} ${p.priority || ""} task still unresolved after supervisor alert` };
    // Phase 8 — Maintenance and Passenger Services
    case "MAINTENANCE_ISSUE_REPORTED":
      return { level: ["High", "Critical"].includes(p.severity) ? "danger" : "warn", title: `Maintenance: ${p.equipment}${p.gate ? ` at gate ${p.gate}` : ""} (${p.severity})`, message: `${p.location}${p.description ? ` — ${p.description}` : ""}` };
    case "MAINTENANCE_ISSUE_RESOLVED":
      return { level: "info", title: `Maintenance fixed: ${p.equipment}${p.gate ? ` at gate ${p.gate}` : ""}`, message: p.resolution || "Marked resolved by Maintenance" };
    case "PASSENGER_UPDATE":
      return { level: "info", title: `Passenger update sent for ${p.flightNumber}`, message: p.title };
    case "ENQUIRY_ANSWERED":
      return { level: "info", title: "Passenger Services replied", message: p.subject };
    default:
      return { level: "info", title: type, message: "" };
  }
};

const passengerMessage = (type, p) => {
  switch (type) {
    case "BAGGAGE_ISSUE_REPORTED":
      return { level: "warn", title: "Update about your bag", message: `We are checking an issue with your bag ${p.tag || ""} on ${p.flightNumber}. Baggage Handling will update you.` };
    case "BAGGAGE_ISSUE_RESOLVED":
      return { level: "info", title: "Your bag issue is resolved", message: `The issue with your bag ${p.tag || ""} on ${p.flightNumber} has been resolved.` };
    case "FLIGHT_DELAYED":
      return { level: "warn", title: `${p.flightNumber} is delayed`, message: "Connections on your journey may be affected — check My Journeys for details." };
    case "GATE_CHANGED":
      return { level: "info", title: `Gate change for ${p.flightNumber}`, message: `Your flight now departs from gate ${p.newGate || "—"}.` };
    case "FLIGHT_CANCELLED":
      return { level: "danger", title: `${p.flightNumber} is cancelled`, message: "Please contact the airline or service desk for rebooking options." };
    case "PASSENGER_UPDATE":
      return { level: "info", title: `${p.flightNumber}: ${p.title}`, message: p.message };
    case "ENQUIRY_ANSWERED":
      return { level: "info", title: `Reply to "${p.subject}"`, message: p.reply };
    default:
      return null;
  }
};

// ---------- rules ----------
const loadRules = async (eventType) => {
  const fromDb = await ImpactRule.find({ eventType, active: true });
  if (fromDb.length) return fromDb;
  // Collection empty / not seeded → use the defaults
  const anyRules = await ImpactRule.countDocuments({});
  return anyRules ? [] : DEFAULT_IMPACT_RULES.filter((r) => r.eventType === eventType);
};

const ruleApplies = (rule, payload) => {
  if (rule.conditions?.requiresGate && !payload.gate) return false;
  const min = rule.conditions?.minSeverity;
  if (!min) return true;
  return SEVERITY_ORDER.indexOf(payload.severity) >= SEVERITY_ORDER.indexOf(min);
};

// Passengers affected by an event: journey owners for flight events, bag owner for bag events
const passengerIdsFor = async (event) => {
  const ids = new Set();
  if (event.payload?.passengerId) ids.add(String(event.payload.passengerId));
  if (event.payload?.flightId) {
    const journeys = await PassengerJourney.find({ "segments.flight": event.payload.flightId, status: "Active" });
    journeys.forEach((j) => ids.add(String(j.passenger)));
  }
  return [...ids];
};

// Insert-if-missing helpers (idempotent)
const upsertNotification = (event, recipientKey, content) =>
  Notification.updateOne(
    { event: event._id, recipientKey },
    {
      // (event + recipientKey come from the filter, so they are not repeated here)
      $setOnInsert: {
        title: content.title,
        message: content.message,
        level: content.level,
        entityType: event.entityType,
        entityId: event.entityId,
      },
    },
    { upsert: true }
  );

const upsertActionItem = (event, rule) =>
  ActionItem.updateOne(
    { event: event._id, ruleKey: rule.key },
    {
      $setOnInsert: {
        correlationId: event.correlationId,
        entityType: event.entityType,
        entityId: event.entityId,
        department: rule.action.department,
        title: rule.action.title,
        details: staffMessage(event.eventType, event.payload || {}).title,
        priority: rule.action.priority || "Medium",
        status: "Open",
        dueAt: new Date(new Date(event.createdAt || Date.now()).getTime() + (rule.action.dueMinutes || 60) * 60000),
      },
    },
    { upsert: true }
  );

// ---------- processing ----------
const processEvent = async (event) => {
  try {
    const payload = event.payload || {};
    const rules = (await loadRules(event.eventType)).filter((r) => ruleApplies(r, payload));

    const staffContent = staffMessage(event.eventType, payload);
    const staffKeys = new Set(rules.flatMap((r) => r.recipients || []));
    // Direct recipients chosen by the code that raised the event (approvers, requester, supervisor)
    (payload.recipients || []).forEach((k) => staffKeys.add(k));
    for (const key of staffKeys) await upsertNotification(event, key, staffContent);

    if (rules.some((r) => r.notifyPassengers)) {
      const content = passengerMessage(event.eventType, payload);
      if (content) {
        for (const id of await passengerIdsFor(event)) await upsertNotification(event, `user:${id}`, content);
      }
    }

    for (const rule of rules) {
      if (rule.action?.department && rule.action?.title) await upsertActionItem(event, rule);
    }

    await OperationalEvent.updateOne({ _id: event._id }, { processed: true, processedAt: new Date(), processingError: null });
    return true;
  } catch (error) {
    console.error(`Event ${event._id} processing failed:`, error.message);
    await OperationalEvent.updateOne({ _id: event._id }, { processingError: error.message }).catch(() => {});
    return false;
  }
};

/**
 * Store an event and process it. Never throws — a failure here must not break the
 * operational update that triggered it; the recovery job retries unprocessed events.
 */
const emitEvent = async ({ eventType, entityType, entityId, actor, department = null, payload = {}, correlationId }) => {
  try {
    const event = await OperationalEvent.create({
      eventType,
      entityType,
      entityId,
      actor: actor || null,
      department,
      payload,
      correlationId: correlationId || `${entityType}:${entityId}`,
    });
    await processEvent(event);
    return event;
  } catch (error) {
    console.error(`Could not record event ${eventType}:`, error.message);
    return null;
  }
};

// Recovery: retry events that were stored but not processed (e.g. server crashed mid-way)
const reprocessPending = async () => {
  const pending = await OperationalEvent.find({ processed: false });
  let ok = 0;
  for (const event of pending) if (await processEvent(event)) ok += 1;
  if (pending.length) console.log(`Recovery: reprocessed ${ok}/${pending.length} pending events`);
  return { pending: pending.length, processed: ok };
};

// Notification "inbox" keys for a user
const recipientKeysFor = (user) => {
  const keys = [`user:${user.id}`, `role:${user.role}`];
  if (DEPARTMENT_ROLES.includes(user.role) && user.department) keys.push(`dept:${user.department}`);
  // Supervisor-only inbox: escalations and delegated approvals (SRS F6, F8)
  if (user.role === "department_supervisor" && user.department) keys.push(`sup:${user.department}`);
  if (user.role === "super_admin") keys.push("role:central_admin");
  return keys;
};

module.exports = { emitEvent, processEvent, reprocessPending, recipientKeysFor, staffMessage, passengerMessage };