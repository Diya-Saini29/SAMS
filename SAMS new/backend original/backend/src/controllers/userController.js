const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { ROLES, DEPARTMENT_ROLES, normalizeRole } = require("../config/roles");
const toUserResponse = require("../utils/userResponse");
const { recordAudit, changes } = require("../services/auditService");
const { USER_FIELDS, validateRoleAndDepartment } = require("../services/applyChanges");
const { createChangeRequest } = require("../services/changeRequestService");

const ROLE_NAMES = {
  passenger: "Passenger",
  department_staff: "Department Staff",
  department_supervisor: "Department Supervisor",
  central_admin: "Central Admin",
  super_admin: "Super Admin",
};
const roleLabel = (role) => ROLE_NAMES[role] || role;

// Only a super admin may create/assign the super_admin role
const canAssignRole = (actor, role) =>
  role !== ROLES.SUPER_ADMIN || actor.role === ROLES.SUPER_ADMIN;

// GET /api/admin/users
const getUsers = async (req, res) => {
  try {
    const users = await User.find().select("-password").sort({ createdAt: -1 });
    const data = users.map((u) => {
      const { permissions, ...rest } = toUserResponse(u);
      return { ...rest, _id: u._id, createdAt: u.createdAt };
    });
    res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/admin/users — admin creates staff / supervisor / admin accounts (SRS FR-1.3)
const createUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body || {};
    const department = DEPARTMENT_ROLES.includes(role) ? req.body.department || null : null;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ success: false, message: "Name, email, password and role are required" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }

    const invalid = validateRoleAndDepartment(role, department);
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    if (!canAssignRole(req.user, role)) {
      return res.status(403).json({ success: false, message: "Only a super admin can create super admins" });
    }
    // Giving someone admin rights is a sensitive change (SRS F6): only a super admin may do it directly
    if (role === ROLES.CENTRAL_ADMIN && req.user.role !== ROLES.SUPER_ADMIN) {
      return res.status(403).json({
        success: false,
        message: "Only a super admin can create Central Admin accounts. Create the account with another role, then request a role change.",
      });
    }

    if (await User.exists({ email: String(email).toLowerCase().trim() })) {
      return res.status(409).json({ success: false, message: "User with this email already exists" });
    }

    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 10),
      role,
      department,
      active: req.body.active !== false && req.body.active !== "false",
    });

    await recordAudit({
      user: req.user,
      action: "USER_CREATED",
      entityType: "User",
      entityId: user._id,
      after: changes({}, user, USER_FIELDS).after,
    });

    const { permissions, ...data } = toUserResponse(user);
    res.status(201).json({ success: true, message: "User created successfully", data: { ...data, _id: user._id } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// PATCH /api/admin/users/:id — change name, role, department, active, or reset password
const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const body = req.body || {};
    const snapshot = { ...user.toObject(), ...normalizeRole(user) };
    const isSelf = String(user._id) === String(req.user.id);

    // Compare against the mapped role, so old accounts ("admin") equal their new role ("central_admin")
    const current = normalizeRole(user);
    const nextRole = body.role ?? current.role;
    const roleChanged = body.role !== undefined && body.role !== current.role;
    const deptChanged =
      body.department !== undefined &&
      DEPARTMENT_ROLES.includes(nextRole) &&
      (body.department || null) !== (current.department || null);
    const nextActive = body.active === undefined ? user.active : body.active !== false && body.active !== "false";

    // Users cannot change their own role/department or deactivate themselves (SRS FR-2.5)
    if (isSelf && (roleChanged || deptChanged || nextActive === false)) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own role, department or active status",
      });
    }

    // Only a super admin may touch super admin accounts or grant that role
    if ((current.role === ROLES.SUPER_ADMIN || nextRole === ROLES.SUPER_ADMIN) && req.user.role !== ROLES.SUPER_ADMIN) {
      return res.status(403).json({ success: false, message: "Only a super admin can manage super admins" });
    }

    // Role / department changes are sensitive (SRS F6): validated now, applied only after approval
    let roleRequest = null;
    if (roleChanged || deptChanged) {
      const nextDept = DEPARTMENT_ROLES.includes(nextRole)
        ? (body.department !== undefined ? body.department : current.department) || null
        : null;
      const invalid = validateRoleAndDepartment(nextRole, nextDept);
      if (invalid) return res.status(400).json({ success: false, message: invalid });
      if (req.user.role === ROLES.SUPER_ADMIN) {
        user.role = nextRole;
        user.department = nextDept;
      } else {
        roleRequest = { role: nextRole, department: nextDept };
      }
    }

    if (body.name !== undefined) user.name = body.name;
    user.active = nextActive;

    if (body.password) {
      if (String(body.password).length < 6) {
        return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
      }
      user.password = await bcrypt.hash(body.password, 10);
    }

    await user.save();

    // Audit trail: role / department / active changes matter most (SRS FR-7.2)
    const diff = changes(snapshot, { ...user.toObject(), ...normalizeRole(user) }, USER_FIELDS);
    if (diff.changed || body.password) {
      await recordAudit({
        user: req.user,
        action: "USER_UPDATED",
        entityType: "User",
        entityId: user._id,
        before: diff.before,
        after: diff.after,
        note: body.password ? "Password reset" : "",
      });
    }

    // Other edits (name, active, password) are routine and already saved; the role change waits
    if (roleRequest) {
      const created = await createChangeRequest({
        type: "USER_ROLE_CHANGE",
        entityType: "User",
        entity: user,
        summary: `Change ${user.name} to ${roleLabel(roleRequest.role)}${roleRequest.department ? ` (${roleRequest.department})` : ""}`,
        changes: roleRequest,
        current: { role: current.role, department: current.department || null },
        user: req.user,
      });
      if (!created.ok) return res.status(created.status).json({ success: false, message: created.message });
      const { permissions, ...data } = toUserResponse(user);
      return res.status(202).json({
        success: true,
        pending: true,
        message: "Saved. The role/department change was sent for approval.",
        data: { ...data, _id: user._id },
      });
    }

    const { permissions, ...data } = toUserResponse(user);
    res.status(200).json({ success: true, message: "User updated successfully", data: { ...data, _id: user._id } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getUsers, createUser, updateUser };