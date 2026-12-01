/**
 * Default impact rules (SRS Table 3.8). Seeded into the ImpactRule collection;
 * also used directly if the collection is empty, so the system works without seeding.
 */
const DEFAULT_IMPACT_RULES = [
  {
    key: "baggage-issue-high",
    eventType: "BAGGAGE_ISSUE_REPORTED",
    conditions: { minSeverity: "High" },
    recipients: ["dept:BAGGAGE", "dept:FLIGHT_OPS"],
    notifyPassengers: true,
    action: { department: "FLIGHT_OPS", title: "Assess flight impact of baggage issue", dueMinutes: 30, priority: "High" },
  },
  {
    key: "baggage-issue-investigate",
    eventType: "BAGGAGE_ISSUE_REPORTED",
    conditions: { minSeverity: null },
    recipients: ["dept:BAGGAGE"],
    notifyPassengers: true,
    action: { department: "BAGGAGE", title: "Investigate baggage issue", dueMinutes: 120, priority: "Medium" },
  },
  {
    key: "baggage-issue-resolved",
    eventType: "BAGGAGE_ISSUE_RESOLVED",
    conditions: { minSeverity: null },
    recipients: ["dept:BAGGAGE", "dept:FLIGHT_OPS"],
    notifyPassengers: true,
    action: { department: null },
  },
  {
    key: "flight-delayed",
    eventType: "FLIGHT_DELAYED",
    conditions: { minSeverity: null },
    recipients: ["dept:GROUND_TRANSPORT", "dept:BAGGAGE"],
    notifyPassengers: true,
    action: { department: "GROUND_TRANSPORT", title: "Adjust pick-ups for delayed flight", dueMinutes: 30, priority: "High" },
  },
  {
    key: "gate-changed",
    eventType: "GATE_CHANGED",
    conditions: { minSeverity: null },
    recipients: ["dept:BAGGAGE", "dept:PASSENGER_SERVICES"],
    notifyPassengers: true,
    action: { department: null },
  },
  {
    key: "flight-cancelled",
    eventType: "FLIGHT_CANCELLED",
    conditions: { minSeverity: null },
    recipients: ["role:central_admin", "dept:GROUND_TRANSPORT", "dept:BAGGAGE"],
    notifyPassengers: true,
    action: { department: "GROUND_TRANSPORT", title: "Rearrange services for cancelled flight", dueMinutes: 30, priority: "High" },
  },
  {
    key: "transport-disrupted",
    eventType: "TRANSPORT_DISRUPTED",
    conditions: { minSeverity: null },
    recipients: ["dept:FLIGHT_OPS", "dept:PASSENGER_SERVICES"],
    notifyPassengers: false,
    action: { department: null },
  },
  // Phase 8 — Maintenance (SRS Table 3.8: "Maintenance issue affecting a gate")
  {
    key: "maintenance-gate",
    eventType: "MAINTENANCE_ISSUE_REPORTED",
    conditions: { minSeverity: null, requiresGate: true },
    recipients: ["dept:FLIGHT_OPS", "dept:GROUND_TRANSPORT"],
    notifyPassengers: false,
    action: { department: "FLIGHT_OPS", title: "Reassign gate if needed", dueMinutes: 30, priority: "High" },
  },
  {
    key: "maintenance-repair",
    eventType: "MAINTENANCE_ISSUE_REPORTED",
    conditions: { minSeverity: null },
    recipients: ["dept:MAINTENANCE"],
    notifyPassengers: false,
    action: { department: "MAINTENANCE", title: "Repair reported equipment", dueMinutes: 240, priority: "Medium" },
  },
  {
    key: "maintenance-resolved",
    eventType: "MAINTENANCE_ISSUE_RESOLVED",
    conditions: { minSeverity: null },
    recipients: ["dept:MAINTENANCE", "dept:FLIGHT_OPS"],
    notifyPassengers: false,
    action: { department: null },
  },
  // Phase 8 — Passenger Services sends an update to passengers with a journey on a flight
  {
    key: "passenger-update",
    eventType: "PASSENGER_UPDATE",
    conditions: { minSeverity: null },
    recipients: [],
    notifyPassengers: true,
    action: { department: null },
  },
  // Phase 8 — Passenger Services replied to a passenger's enquiry
  {
    key: "enquiry-answered",
    eventType: "ENQUIRY_ANSWERED",
    conditions: { minSeverity: null },
    recipients: [],
    notifyPassengers: true,
    action: { department: null },
  },
];

const SEVERITY_ORDER = ["Low", "Medium", "High", "Critical"];

module.exports = { DEFAULT_IMPACT_RULES, SEVERITY_ORDER };