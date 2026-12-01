const mongoose = require("mongoose");
const ActionItem = require("../models/ActionItem");
const User = require("../models/User");
const { ROLES, DEPARTMENT_ROLES } = require("../config/roles");
const { recordAudit } = require("../services/auditService");

const isDeptUser = (u) => DEPARTMENT_ROLES.includes(u.role);
const isAdmin = (u) => [ROLES.CENTRAL_ADMIN, ROLES.SUPER_ADMIN].includes(u.role);

// Departments see their own tasks; admins see all (SRS Table 3.4)
const scopeFilter = (user) => (isDeptUser(user) ? { department: user.department } : {});

// GET /api/action-items?status=open
const getActionItems = async (req, res) => {
  try {
    const filter = scopeFilter(req.user);
    if (req.query.status === "open") filter.status = { $in: ["Open", "In Progress"] };
    const rows = await ActionItem.find(filter)
      .populate("assignee", "name")
      .populate("resolvedBy", "name")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/action-items/team — people a supervisor can assign tasks to
const getTeam = async (req, res) => {
  try {
    if (!isDeptUser(req.user)) return res.status(200).json({ success: true, data: [] });
    const users = await User.find({ department: req.user.department, active: true }).select("name role");
    res.status(200).json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/action-items/:id  body: { status?, resolution?, assignee? }
const updateActionItem = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }
    const item = await ActionItem.findOne({ _id: req.params.id, ...scopeFilter(req.user) });
    if (!item) return res.status(404).json({ success: false, message: "Task not found" });

    const { status, resolution, assignee } = req.body || {};
    const oldStatus = item.status;
    const oldAssignee = item.assignee ? String(item.assignee) : null;
    let newAssigneeName = null;

    // Assigning / reassigning is a supervisor power (SRS FR-5.8)
    if (assignee !== undefined) {
      if (req.user.role !== ROLES.DEPARTMENT_SUPERVISOR && !isAdmin(req.user)) {
        return res.status(403).json({ success: false, message: "Only a supervisor can assign tasks" });
      }
      if (assignee) {
        const target = await User.findById(assignee);
        if (!target || target.department !== item.department) {
          return res.status(400).json({ success: false, message: "Assignee must be in the task's department" });
        }
        newAssigneeName = target.name;
      }
      item.assignee = assignee || null;
    }

    if (status !== undefined) {
      if (item.status === "Resolved" && status !== "Resolved") {
        return res.status(400).json({ success: false, message: "Resolved tasks cannot be reopened" });
      }
      if (status === "Resolved") {
        const note = String(resolution ?? "").trim();
        if (!note) return res.status(400).json({ success: false, message: "Add a resolution note to resolve the task" });
        item.resolution = note;
        item.resolvedAt = new Date();
        item.resolvedBy = req.user.id;
      }
      item.status = status;
    }

    await item.save();

    // Audit trail → shows on the incident timeline (SRS FR-7.1, FR-7.2)
    const audit = { user: req.user, entityType: "ActionItem", entityId: item._id, correlationId: item.correlationId };
    const nowAssignee = item.assignee ? String(item.assignee) : null;
    if (assignee !== undefined && nowAssignee !== oldAssignee) {
      const old = oldAssignee ? await User.findById(oldAssignee).select("name") : null;
      await recordAudit({
        ...audit,
        action: "TASK_ASSIGNED",
        before: { assignee: old?.name || null },
        after: { assignee: newAssigneeName },
        note: item.title,
      });
    }
    if (status !== undefined && item.status !== oldStatus) {
      await recordAudit({
        ...audit,
        action: item.status === "Resolved" ? "TASK_RESOLVED" : "TASK_STATUS_CHANGED",
        before: { status: oldStatus },
        after: { status: item.status },
        note: item.status === "Resolved" ? item.resolution : item.title,
      });
    }

    const fresh = await ActionItem.findById(item._id).populate("assignee", "name").populate("resolvedBy", "name");
    res.status(200).json({ success: true, message: "Task updated", data: fresh });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getActionItems, getTeam, updateActionItem };