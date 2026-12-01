// Display labels for roles and departments (must match the backend config)
export const ROLE_LABELS = {
  passenger: 'Passenger',
  department_staff: 'Department Staff',
  department_supervisor: 'Department Supervisor',
  central_admin: 'Central Admin',
  super_admin: 'Super Admin',
};

export const DEPARTMENT_LABELS = {
  FLIGHT_OPS: 'Flight Operations',
  BAGGAGE: 'Baggage Handling',
  GROUND_TRANSPORT: 'Ground Transport',
  MAINTENANCE: 'Maintenance',
  PASSENGER_SERVICES: 'Passenger Services',
};

export const DEPARTMENT_ROLES = ['department_staff', 'department_supervisor'];

export const roleLabel = role => ROLE_LABELS[role] || String(role || '').replace(/_/g, ' ');

// e.g. "Department Staff · Baggage Handling"
export const userRoleText = user =>
  user?.department
    ? `${roleLabel(user.role)} · ${DEPARTMENT_LABELS[user.department] || user.department}`
    : roleLabel(user?.role);