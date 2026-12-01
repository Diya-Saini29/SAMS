/**
 * Approval policy (SRS F6, Section 3.2.6).
 * Sensitive changes in the MVP:
 *   - cancelling a flight
 *   - moving a departure time by more than 60 minutes
 *   - deleting a flight or transport record
 *   - assigning or changing a role or department
 * Everything else that is valid and authorized is routine and applies immediately (FR-6.1).
 *
 * Rule strings for approvers / urgent:
 *   "central_admin"          any central administrator
 *   "supervisor:CODE"        supervisor of that department (delegated approval)
 * super_admin can always approve. Nobody can approve their own request (FR-6.5).
 */
const CHANGE_TYPES = {
  FLIGHT_CANCEL: {
    label: "Cancel flight",
    approvers: ["central_admin"],
    // Urgent path (FR-6.4): Flight Ops supervisor may apply now; Central Admin reviews afterwards
    urgent: ["supervisor:FLIGHT_OPS"],
  },
  FLIGHT_RESCHEDULE: {
    label: "Move departure by more than 60 min",
    approvers: ["central_admin"],
    urgent: ["supervisor:FLIGHT_OPS"],
  },
  FLIGHT_DELETE: {
    label: "Delete flight",
    approvers: ["central_admin"],
    urgent: [],
  },
  TRANSPORT_DELETE: {
    label: "Delete transport record",
    // Delegated approval: the Ground Transport supervisor may also decide (SRS 2.2)
    approvers: ["central_admin", "supervisor:GROUND_TRANSPORT"],
    urgent: [],
  },
  USER_ROLE_CHANGE: {
    label: "Change role / department",
    approvers: ["central_admin"],
    urgent: [],
  },
};

const RESCHEDULE_THRESHOLD_MINUTES = 60;
const APPROVAL_DUE_MINUTES = 15; // SRS Table 3.8: approval decision due in 15 min

const ruleMatches = (rule, user) => {
  if (rule === "central_admin") return user.role === "central_admin";
  if (rule.startsWith("supervisor:")) {
    return user.role === "department_supervisor" && user.department === rule.slice(11);
  }
  return false;
};

// Can this user approve / reject a request of this type? (requester check is separate)
const canApproveType = (user, type) =>
  user.role === "super_admin" || (CHANGE_TYPES[type]?.approvers || []).some((r) => ruleMatches(r, user));

// May this user use the urgent path for this type?
const canUseUrgent = (user, type) => (CHANGE_TYPES[type]?.urgent || []).some((r) => ruleMatches(r, user));

// Notification inbox keys of the people who can decide (for "approval needed" alerts)
const approverKeys = (type) =>
  (CHANGE_TYPES[type]?.approvers || []).map((r) => (r === "central_admin" ? "role:central_admin" : `sup:${r.slice(11)}`));

module.exports = {
  CHANGE_TYPES,
  RESCHEDULE_THRESHOLD_MINUTES,
  APPROVAL_DUE_MINUTES,
  canApproveType,
  canUseUrgent,
  approverKeys,
};