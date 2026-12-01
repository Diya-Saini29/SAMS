/**
 * Central Administration overview (SRS FR-9.3, API "GET /api/admin/overview").
 * Cross-department incidents, pending approvals, overdue tasks and acknowledgement status —
 * every number is counted from the database (SRS FR-9.5).
 */
const OperationalEvent = require("../models/OperationalEvent");
const ChangeRequest = require("../models/ChangeRequest");
const ActionItem = require("../models/ActionItem");
const Notification = require("../models/Notification");
const { summarise } = require("./incidentController");
const { DEPARTMENTS } = require("../config/departments");

const OPEN_TASK = ["Open", "In Progress"];

// GET /api/admin/overview
const getOverview = async (req, res) => {
  try {
    const now = new Date();
    const [events, requests, tasks, notes] = await Promise.all([
      OperationalEvent.find({}).sort({ createdAt: 1 }),
      ChangeRequest.find({ status: { $in: ["Pending", "Urgent-applied"] } }),
      ActionItem.find({ status: { $in: OPEN_TASK } }),
      Notification.find({}).select("recipientKey acknowledgedAt"),
    ]);

    // Incidents (same grouping as the Incidents page)
    const incidents = await summarise(events.slice(-1000));
    const openIncidents = incidents
      .filter((i) => i.status !== "Closed" && i.status !== "Resolved")
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    // Approvals
    const pending = requests.filter((r) => r.status === "Pending");
    const approvals = {
      pending: pending.length,
      overdue: pending.filter((r) => r.dueAt && new Date(r.dueAt) < now).length,
      urgentToReview: requests.filter((r) => r.status === "Urgent-applied").length,
    };

    // Tasks, per department
    const isOverdue = (t) => t.dueAt && new Date(t.dueAt) < now;
    const byDepartment = DEPARTMENTS.map((d) => {
      const mine = tasks.filter((t) => t.department === d.code);
      return { code: d.code, name: d.name, open: mine.length, overdue: mine.filter(isOverdue).length };
    }).filter((d) => d.open > 0);
    const taskSummary = {
      open: tasks.length,
      overdue: tasks.filter(isOverdue).length,
      escalatedToAdmin: tasks.filter((t) => t.escalationLevel >= 2).length,
      byDepartment,
    };

    // Acknowledgement status of staff alerts (passenger alerts excluded)
    const staffNotes = notes.filter((n) => !String(n.recipientKey).startsWith("user:"));
    const acknowledged = staffNotes.filter((n) => n.acknowledgedAt).length;
    const alerts = {
      total: staffNotes.length,
      acknowledged,
      unacknowledged: staffNotes.length - acknowledged,
      ackRate: staffNotes.length ? Math.round((acknowledged / staffNotes.length) * 100) : 100,
    };

    res.status(200).json({
      success: true,
      data: {
        generatedAt: now,
        incidents: { open: openIncidents.length, total: incidents.length, latest: openIncidents.slice(0, 5) },
        approvals,
        tasks: taskSummary,
        alerts,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getOverview };