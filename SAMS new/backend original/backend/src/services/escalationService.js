/**
 * Overdue-task escalation (SRS F8). Run by a server timer every ESCALATION_CHECK_SECONDS.
 *   Step 1: task passes its due time, still unresolved  -> mark Overdue, alert the supervisor (FR-8.2)
 *   Step 2: rule says so, still unresolved N min later  -> alert Central Administration (FR-8.3)
 * Each step uses a conditional update, so it happens once, and never for a resolved task (FR-8.4).
 */
const ActionItem = require("../models/ActionItem");
const { ESCALATION_RULES } = require("../config/escalationRules");
const { DEPARTMENTS } = require("../config/departments");
const { emitEvent } = require("./eventService");
const { recordAudit } = require("./auditService");

const SYSTEM = { id: null, name: "System (escalation)", role: null, department: null };
const deptName = (code) => DEPARTMENTS.find((d) => d.code === code)?.name || code;
const OPEN = { $in: ["Open", "In Progress"] };

const raise = async (eventType, task, recipients, action, after) => {
  await recordAudit({
    user: SYSTEM,
    action,
    entityType: "ActionItem",
    entityId: task._id,
    correlationId: task.correlationId,
    after,
    note: task.title,
  });
  await emitEvent({
    eventType,
    entityType: "ActionItem",
    entityId: task._id,
    actor: null,
    department: task.department,
    correlationId: task.correlationId,
    payload: {
      title: task.title,
      department: deptName(task.department),
      priority: task.priority,
      dueAt: task.dueAt,
      recipients,
    },
  });
};

const checkOverdueTasks = async (now = new Date()) => {
  const tasks = await ActionItem.find({ status: OPEN });
  let overdue = 0;
  let escalated = 0;

  for (const task of tasks) {
    if (!task.dueAt || new Date(task.dueAt) > now) continue;
    const rule = ESCALATION_RULES[task.priority] || ESCALATION_RULES.Medium;

    // Step 1 — first time we see it overdue
    if (!task.overdueAt) {
      const level = rule.notifySupervisor ? 1 : 0;
      const marked = await ActionItem.updateOne(
        { _id: task._id, overdueAt: null, status: OPEN },
        { $set: { overdueAt: now, escalationLevel: level, escalatedAt: level ? now : null } }
      );
      if (!marked.matchedCount) continue;
      overdue += 1;
      await raise(
        "TASK_OVERDUE",
        task,
        rule.notifySupervisor ? [`sup:${task.department}`] : [],
        "TASK_OVERDUE",
        { overdue: true, escalationLevel: level, notified: rule.notifySupervisor ? `${deptName(task.department)} supervisor` : "nobody (Low priority)" }
      );
      continue;
    }

    // Step 2 — still open long after the supervisor was alerted
    const after = rule.escalateToAdminAfterMinutes;
    if (task.escalationLevel === 1 && after && task.escalatedAt && now - new Date(task.escalatedAt) >= after * 60000) {
      const moved = await ActionItem.updateOne(
        { _id: task._id, escalationLevel: 1, status: OPEN },
        { $set: { escalationLevel: 2, escalatedAt: now } }
      );
      if (!moved.matchedCount) continue;
      escalated += 1;
      await raise("TASK_ESCALATED", task, ["role:central_admin"], "TASK_ESCALATED", { escalationLevel: 2, notified: "Central Administration" });
    }
  }

  if (overdue || escalated) console.log(`Escalation check: ${overdue} overdue, ${escalated} escalated to Central Admin`);
  return { overdue, escalated };
};

module.exports = { checkOverdueTasks };