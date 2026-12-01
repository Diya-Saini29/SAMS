// Airport departments. A department is NOT a role.
// phase: "core" = built in the MVP, "phased" = added later.
const DEPARTMENTS = [
  { code: "FLIGHT_OPS", name: "Flight Operations", phase: "core" },
  { code: "BAGGAGE", name: "Baggage Handling", phase: "core" },
  { code: "GROUND_TRANSPORT", name: "Ground Transport", phase: "core" },
  { code: "MAINTENANCE", name: "Maintenance", phase: "phased" },
  { code: "PASSENGER_SERVICES", name: "Passenger Services", phase: "phased" },
];

const DEPARTMENT_CODES = DEPARTMENTS.map((d) => d.code);

module.exports = { DEPARTMENTS, DEPARTMENT_CODES };