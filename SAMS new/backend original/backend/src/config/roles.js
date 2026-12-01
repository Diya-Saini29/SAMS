// The 5 roles from the SRS (Section 2.2).
const ROLES = {
  PASSENGER: "passenger",
  DEPARTMENT_STAFF: "department_staff",
  DEPARTMENT_SUPERVISOR: "department_supervisor",
  CENTRAL_ADMIN: "central_admin",
  SUPER_ADMIN: "super_admin",
};

const ROLE_VALUES = Object.values(ROLES);

// Roles that must belong to a department
const DEPARTMENT_ROLES = [ROLES.DEPARTMENT_STAFF, ROLES.DEPARTMENT_SUPERVISOR];

// Prototype roles -> new role + department (SRS 2.2), so old accounts keep working
const LEGACY_ROLE_MAP = {
  admin: { role: ROLES.CENTRAL_ADMIN, department: null },
  airline_staff: { role: ROLES.DEPARTMENT_STAFF, department: "FLIGHT_OPS" },
  staff: { role: ROLES.DEPARTMENT_STAFF, department: "BAGGAGE" },
  transport_operator: { role: ROLES.DEPARTMENT_STAFF, department: "GROUND_TRANSPORT" },
  visitor: { role: ROLES.PASSENGER, department: null }, // visitor login role is retired
};

// Returns { role, department } in the new format for any user (old or new)
const normalizeRole = (user) => {
  const legacy = LEGACY_ROLE_MAP[user.role];
  if (legacy) return { ...legacy };
  return {
    role: user.role,
    department: DEPARTMENT_ROLES.includes(user.role) ? user.department || null : null,
  };
};

module.exports = { ROLES, ROLE_VALUES, DEPARTMENT_ROLES, LEGACY_ROLE_MAP, normalizeRole };