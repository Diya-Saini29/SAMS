const { normalizeRole } = require("../config/roles");
const { permissionsFor } = require("../config/permissions");

// Safe user object sent to the frontend (never includes the password)
const toUserResponse = (user) => {
  const { role, department } = normalizeRole(user);
  const safe = {
    id: user._id,
    name: user.name,
    email: user.email,
    role,
    department,
    active: user.active !== false,
  };
  return { ...safe, permissions: permissionsFor(safe) };
};

module.exports = toUserResponse;