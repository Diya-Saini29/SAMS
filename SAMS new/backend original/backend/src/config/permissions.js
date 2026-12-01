/**
 * SAMS permission matrix — the single place where access is defined (SRS FR-2.7, Table 3.4).
 *
 * Rule strings:
 *   "passenger"        any passenger
 *   "passenger:own"    passenger, only records linked to them
 *   "central_admin"    central administrator
 *   "dept:CODE"        staff or supervisor of that department
 *   "dept:*"           staff or supervisor of any department
 * super_admin is always allowed.
 *
 * Sensitive changes (cancel / reschedule > 60 min / delete flight, delete transport,
 * role changes) need approval — see config/approvals.js (SRS F6).
 */
const { ROLES, DEPARTMENT_ROLES } = require("./roles");

const ACTIONS = ["read", "create", "update", "delete"];

const PERMISSIONS = {
  flights: {
    read: ["passenger", "dept:*", "central_admin"],
    create: ["dept:FLIGHT_OPS"],
    update: ["dept:FLIGHT_OPS"],
    delete: ["dept:FLIGHT_OPS"],
  },
  luggage: {
    read: ["passenger:own", "dept:BAGGAGE", "dept:FLIGHT_OPS", "central_admin"],
    create: ["dept:BAGGAGE"],
    update: ["dept:BAGGAGE"],
    delete: ["dept:BAGGAGE"],
  },
  transportation: {
    read: ["passenger", "dept:GROUND_TRANSPORT", "dept:FLIGHT_OPS", "dept:PASSENGER_SERVICES", "central_admin"],
    create: ["dept:GROUND_TRANSPORT"],
    update: ["dept:GROUND_TRANSPORT"],
    delete: ["dept:GROUND_TRANSPORT"],
  },
  visitors: {
    read: ["central_admin"],
    create: ["central_admin"],
    update: ["central_admin"],
    delete: ["central_admin"],
  },
  staff: {
    read: ["central_admin"],
    create: ["central_admin"],
    update: ["central_admin"],
    delete: ["central_admin"],
  },
  // Passenger journeys (SRS Table 3.4): passengers manage their own; admin can read
  journeys: {
    read: ["passenger:own", "central_admin"],
    create: ["passenger:own"],
    update: ["passenger:own"],
    delete: ["passenger:own"],
  },
  // Announcements: Passenger Services + Central Admin write; every department reads (SRS Table 3.4).
  // Public sees published only.
  announcements: {
    read: ["dept:*", "central_admin"],
    create: ["dept:PASSENGER_SERVICES", "central_admin"],
    update: ["dept:PASSENGER_SERVICES", "central_admin"],
    delete: ["dept:PASSENGER_SERVICES", "central_admin"],
  },
  // Baggage issues (SRS Table 3.4): Baggage creates/updates; Flight Ops + Passenger Services see summaries
  baggageIssues: {
    read: ["dept:BAGGAGE", "dept:FLIGHT_OPS", "dept:PASSENGER_SERVICES", "central_admin"],
    create: ["dept:BAGGAGE"],
    update: ["dept:BAGGAGE"],
    delete: [],
  },
  // Phase 8 — Maintenance issues (SRS Table 3.4): Maintenance reports/updates; Flight Ops sees gate impact
  maintenanceIssues: {
    read: ["dept:MAINTENANCE", "dept:FLIGHT_OPS", "central_admin"],
    create: ["dept:MAINTENANCE"],
    update: ["dept:MAINTENANCE"],
    delete: [],
  },
  // Phase 8 — Service enquiries: passengers ask (own only), Passenger Services replies
  enquiries: {
    read: ["passenger:own", "dept:PASSENGER_SERVICES", "central_admin"],
    create: ["passenger:own"],
    update: ["dept:PASSENGER_SERVICES"],
    delete: [],
  },
  // Phase 8 — Passenger updates + journey summaries (counts only, no identities)
  passengerUpdates: {
    read: ["dept:PASSENGER_SERVICES", "central_admin"],
    create: ["dept:PASSENGER_SERVICES"],
    update: [],
    delete: [],
  },
  // Action items: each department works on its own; Central Admin reads all
  actionItems: {
    read: ["dept:*", "central_admin"],
    create: [], // created only by impact rules
    update: ["dept:*"],
    delete: [],
  },
  // Incident timeline (SRS F7): involved departments + Central Admin (department check is in the controller)
  incidents: {
    read: ["dept:*", "central_admin"],
    create: [],
    update: [],
    delete: [],
  },
  // Change requests (SRS F6): departments see their own; who may approve is in config/approvals.js
  changeRequests: {
    read: ["dept:*", "central_admin"],
    create: [], // created by the normal update/delete endpoints when a change is sensitive
    update: [],
    delete: [],
  },
  // Audit logs: read-only, Central Admin (SRS Table 3.4, FR-7.3)
  auditLogs: {
    read: ["central_admin"],
    create: [],
    update: [],
    delete: [],
  },
  // Central Admin cross-department overview (SRS FR-9.3)
  overview: {
    read: ["central_admin"],
    create: [],
    update: [],
    delete: [],
  },
  users: {
    read: ["central_admin"],
    create: ["central_admin"],
    update: ["central_admin"],
    delete: [], // users are deactivated, never deleted
  },
};

/**
 * Fields a rule may NOT see when reading (SRS: "relevant summaries only").
 * Flight Ops can see bag status per flight, but not passengers' personal details.
 */
const HIDDEN_FIELDS = {
  luggage: {
    "dept:FLIGHT_OPS": ["passengerName", "passenger"],
  },
};

const ruleMatches = (rule, user) => {
  if (rule === "passenger" || rule === "passenger:own") return user.role === ROLES.PASSENGER;
  if (rule === "central_admin") return user.role === ROLES.CENTRAL_ADMIN;
  if (rule.startsWith("dept:")) {
    if (!DEPARTMENT_ROLES.includes(user.role) || !user.department) return false;
    const code = rule.slice(5);
    return code === "*" || code === user.department;
  }
  return false;
};

/**
 * Can this user do `action` on `resource`?
 * Returns { allowed: boolean, scope: "all" | "own" }
 */
const check = (user, resource, action) => {
  if (!user) return { allowed: false, scope: "all" };
  if (user.role === ROLES.SUPER_ADMIN) return { allowed: true, scope: "all" };

  const rules = PERMISSIONS[resource]?.[action] || [];
  const match = rules.find((rule) => ruleMatches(rule, user));

  if (!match) return { allowed: false, scope: "all" };
  return { allowed: true, scope: match.endsWith(":own") ? "own" : "all" };
};

// Fields this user must not receive for a resource, e.g. ["passengerName", "passenger"]
const hiddenFieldsFor = (user, resource) => {
  if (!user || user.role === ROLES.SUPER_ADMIN) return [];
  const rules = HIDDEN_FIELDS[resource] || {};
  return Object.entries(rules)
    .filter(([rule]) => ruleMatches(rule, user))
    .flatMap(([, fields]) => fields);
};

// Whole matrix for one user, e.g. { flights: { read: true, create: false, ... } }
const permissionsFor = (user) =>
  Object.fromEntries(
    Object.keys(PERMISSIONS).map((resource) => [
      resource,
      Object.fromEntries(ACTIONS.map((a) => [a, check(user, resource, a).allowed])),
    ])
  );

module.exports = { PERMISSIONS, ACTIONS, HIDDEN_FIELDS, check, permissionsFor, hiddenFieldsFor };