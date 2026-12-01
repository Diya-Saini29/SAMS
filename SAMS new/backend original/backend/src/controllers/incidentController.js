/**
 * Incidents + incident timeline (SRS F7).
 * An "incident" = all events that share one correlationId, e.g. "BaggageIssue:<id>" or "Flight:<id>".
 * The timeline is built ONLY from persisted records (SRS FR-7.5):
 *   OperationalEvents, Notifications (+ acknowledgements), ActionItems and AuditLogs.
 */
const OperationalEvent = require("../models/OperationalEvent");
const Notification = require("../models/Notification");
const ActionItem = require("../models/ActionItem");
const AuditLog = require("../models/AuditLog");
const BaggageIssue = require("../models/BaggageIssue");
const MaintenanceIssue = require("../models/MaintenanceIssue");
const { staffMessage } = require("../services/eventService");
const { DEPARTMENTS } = require("../config/departments");
const { DEPARTMENT_ROLES } = require("../config/roles");

const KEY_PATTERN = /^(BaggageIssue|MaintenanceIssue|Flight|Transportation):[a-f0-9]{24}$/i;
const ISSUE_MODELS = { BaggageIssue, MaintenanceIssue };
const deptName = (code) => DEPARTMENTS.find((d) => d.code === code)?.name || code;
const isDeptUser = (u) => DEPARTMENT_ROLES.includes(u.role);

// "dept:BAGGAGE" -> "Baggage Handling", "role:central_admin" -> "Central Administration"
const recipientLabel = (key) => {
  const [kind, value] = String(key).split(":");
  if (kind === "dept") return deptName(value);
  if (kind === "role") return value === "central_admin" ? "Central Administration" : value;
  if (kind === "sup") return `${deptName(value)} supervisor`;
  return "Passenger";
};

// Title from the incident's own events (approval / escalation events don't carry flight details)
const titleFor = (key, list) => {
  const first = list[0];
  const withData = list.find((e) => e.payload?.flightNumber || e.payload?.route) || first;
  const p = withData.payload || {};
  if (key.startsWith("Flight:")) return `Flight ${p.flightNumber || ""}`.trim();
  if (key.startsWith("Transportation:")) return `Transport ${p.route || ""}${p.flightNumber ? ` (${p.flightNumber})` : ""}`.trim();
  return staffMessage(first.eventType, first.payload || {}).title;
};

// Timeline entry type for each event type
const kindOf = (eventType) => {
  if (["BAGGAGE_ISSUE_REPORTED", "MAINTENANCE_ISSUE_REPORTED"].includes(eventType)) return "report";
  if (["BAGGAGE_ISSUE_RESOLVED", "MAINTENANCE_ISSUE_RESOLVED"].includes(eventType)) return "resolution";
  if (["CHANGE_APPROVED", "CHANGE_REJECTED", "CHANGE_URGENT_APPLIED", "CHANGE_POST_REVIEWED"].includes(eventType)) return "decision";
  if (eventType === "CHANGE_REQUESTED") return "approval_request";
  if (["TASK_OVERDUE", "TASK_ESCALATED"].includes(eventType)) return "escalation";
  return "event";
};

// In approval events a "user:" recipient is the staff requester, not a passenger
const isPassengerNote = (event, n) => String(n.recipientKey).startsWith("user:") && !String(event.eventType).startsWith("CHANGE_");

// Builds a summary for each incident key (events must be oldest → newest)
const summarise = async (allEvents) => {
  // Only real incident keys (e.g. not "User:<id>" role-change requests or enquiries)
  const events = allEvents.filter((e) => KEY_PATTERN.test(String(e.correlationId || "")));
  const groups = new Map();
  for (const e of events) {
    if (!groups.has(e.correlationId)) groups.set(e.correlationId, []);
    groups.get(e.correlationId).push(e);
  }
  const keys = [...groups.keys()];
  const eventIds = events.map((e) => e._id);

  const idsOf = (type) => events.filter((e) => e.entityType === type).map((e) => e.entityId);
  const [tasks, notes, bagIssues, mntIssues] = await Promise.all([
    ActionItem.find({ correlationId: { $in: keys } }),
    Notification.find({ event: { $in: eventIds } }),
    BaggageIssue.find({ _id: { $in: idsOf("BaggageIssue") } }),
    MaintenanceIssue.find({ _id: { $in: idsOf("MaintenanceIssue") } }),
  ]);
  const issues = [...bagIssues, ...mntIssues];

  const eventKey = new Map(events.map((e) => [String(e._id), e.correlationId]));

  return keys.map((key) => {
    const list = groups.get(key);
    const first = list[0];
    const last = list[list.length - 1];
    const myTasks = tasks.filter((t) => t.correlationId === key);
    const myNotes = notes.filter((n) => eventKey.get(String(n.event)) === key);

    const departments = new Set();
    list.forEach((e) => e.department && departments.add(e.department));
    myTasks.forEach((t) => departments.add(t.department));
    myNotes.forEach((n) => {
      const k = String(n.recipientKey);
      if (k.startsWith("dept:") || k.startsWith("sup:")) departments.add(k.slice(k.indexOf(":") + 1));
    });

    const openTasks = myTasks.filter((t) => t.status !== "Resolved").length;
    const issue = ISSUE_MODELS[first.entityType] ? issues.find((i) => String(i._id) === String(first.entityId)) : null;
    const status = issue ? issue.status : openTasks ? "Open" : "Closed";
    const staffNotes = myNotes.filter((n) => !String(n.recipientKey).startsWith("user:"));

    return {
      key,
      entityType: first.entityType,
      entityId: first.entityId,
      title: titleFor(key, list),
      latest: staffMessage(last.eventType, last.payload || {}).title,
      severity: first.payload?.severity || null,
      status,
      startedAt: first.createdAt,
      updatedAt: last.createdAt,
      eventCount: list.length,
      departments: [...departments],
      openTasks,
      totalTasks: myTasks.length,
      unacknowledged: staffNotes.filter((n) => !n.acknowledgedAt).length,
    };
  });
};

// Department users only see incidents their department is involved in (SRS 5.2: "Involved departments; Central Administration")
const canSee = (user, incident) => !isDeptUser(user) || incident.departments.includes(user.department);

// GET /api/incidents?status=open
const getIncidents = async (req, res) => {
  try {
    const events = await OperationalEvent.find({}).sort({ createdAt: 1 });
    const recent = events.slice(-1000); // keep the list fast on big demo databases
    let rows = (await summarise(recent)).filter((i) => canSee(req.user, i));
    if (req.query.status === "open") rows = rows.filter((i) => i.status !== "Closed" && i.status !== "Resolved");
    rows.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Short "status: Scheduled → Delayed" text from an audit before/after
const describeChange = (before, after) =>
  Object.keys(after || before || {})
    .map((k) => `${k}: ${fmt(before?.[k])} → ${fmt(after?.[k])}`)
    .join(", ");
const fmt = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    return new Date(v).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  }
  return String(v);
};

// Timeline order when two entries share the same timestamp
const RANK = { report: 0, approval_request: 1, decision: 2, change: 3, event: 4, notification: 5, task: 6, escalation: 7, acknowledgement: 8, task_update: 9, task_completed: 10, resolution: 11 };

// GET /api/incidents/:key/timeline
const getTimeline = async (req, res) => {
  try {
    const key = String(req.params.key || "");
    if (!KEY_PATTERN.test(key)) return res.status(404).json({ success: false, message: "Incident not found" });

    const events = await OperationalEvent.find({ correlationId: key }).populate("actor", "name").sort({ createdAt: 1 });
    if (!events.length) return res.status(404).json({ success: false, message: "Incident not found" });

    const [incident] = await summarise(events);
    if (!incident || !canSee(req.user, incident)) return res.status(404).json({ success: false, message: "Incident not found" });

    const [notes, tasks, audits] = await Promise.all([
      Notification.find({ event: { $in: events.map((e) => e._id) } }).populate("acknowledgedBy", "name"),
      ActionItem.find({ correlationId: key }),
      AuditLog.find({ correlationId: key }).sort({ createdAt: 1 }),
    ]);

    const items = [];
    const add = (item) => items.push({ actor: null, department: null, detail: "", ...item });

    // 1) Events: report, operational changes, resolution
    for (const e of events) {
      const msg = staffMessage(e.eventType, e.payload || {});
      const kind = kindOf(e.eventType);
      add({ at: e.createdAt, kind, title: msg.title, detail: msg.message, actor: e.actor?.name || null, department: e.department ? deptName(e.department) : null });
    }

    // 2) Notifications + acknowledgements. Passenger alerts are grouped (no personal data).
    for (const e of events) {
      const forEvent = notes.filter((n) => String(n.event) === String(e._id));
      const staff = forEvent.filter((n) => !isPassengerNote(e, n));
      const pax = forEvent.filter((n) => isPassengerNote(e, n));
      for (const n of staff) {
        const who = String(n.recipientKey).startsWith("user:") ? "Requester" : recipientLabel(n.recipientKey);
        add({ at: n.createdAt, kind: "notification", title: `${who} notified`, detail: n.title });
        if (n.acknowledgedAt) {
          add({
            at: n.acknowledgedAt,
            kind: "acknowledgement",
            title: `${String(n.recipientKey).startsWith("user:") ? "Requester" : recipientLabel(n.recipientKey)} acknowledged the alert`,
            detail: `Seen only — this does not complete a task. (${n.title})`,
            actor: n.acknowledgedBy?.name || null,
          });
        }
      }
      if (pax.length) {
        const seen = pax.filter((n) => n.acknowledgedAt).length;
        add({ at: pax[0].createdAt, kind: "notification", title: `${pax.length} passenger${pax.length > 1 ? "s" : ""} notified`, detail: `${seen} acknowledged` });
      }
    }

    // 3) Tasks created by impact rules
    for (const t of tasks) {
      const due = t.dueAt ? `, due ${fmt(new Date(t.dueAt).toISOString())}` : "";
      add({ at: t.createdAt, kind: "task", title: `Task for ${deptName(t.department)}: ${t.title}`, detail: `${t.priority} priority${due}`, department: deptName(t.department) });
    }

    // 4) Recorded decisions and changes from the audit log
    const taskById = new Map(tasks.map((t) => [String(t._id), t]));
    for (const a of audits) {
      const task = taskById.get(String(a.entityId));
      const dept = task ? deptName(task.department) : a.department ? deptName(a.department) : null;
      const base = { at: a.createdAt, actor: a.actorName, department: dept };
      switch (a.action) {
        case "TASK_ASSIGNED":
          add({ ...base, kind: "task_update", title: a.after?.assignee ? `Task assigned to ${a.after.assignee}` : "Task unassigned", detail: task?.title || a.note });
          break;
        case "TASK_STATUS_CHANGED":
          add({ ...base, kind: "task_update", title: `Task moved to ${a.after?.status}`, detail: task?.title || a.note });
          break;
        case "TASK_RESOLVED":
          add({ ...base, kind: "task_completed", title: `Task completed${task ? ` (${deptName(task.department)})` : ""}`, detail: a.note });
          break;
        case "ISSUE_UPDATED":
        case "PASSENGER_UPDATE_SENT":
        case "FLIGHT_UPDATED":
        case "FLIGHT_CREATED":
        case "TRANSPORT_UPDATED":
        case "TRANSPORT_CREATED": {
          if (a.action === "PASSENGER_UPDATE_SENT") {
            add({ ...base, kind: "change", title: "Passenger update sent", detail: `${a.after?.title || ""} (${a.after?.recipients ?? 0} passengers)` });
            break;
          }
          const what = ISSUE_MODELS[a.entityType] ? "Issue" : a.entityType === "Flight" ? "Flight" : "Transport";
          add({ ...base, kind: "change", title: `${what} ${a.action.endsWith("CREATED") ? "created" : "updated"}`, detail: describeChange(a.before, a.after) });
          break;
        }
        default:
          // ISSUE_REPORTED / ISSUE_RESOLVED are already shown as events; acknowledgements come from the notification itself
          break;
      }
    }

    items.sort((x, y) => new Date(x.at) - new Date(y.at) || (RANK[x.kind] ?? 99) - (RANK[y.kind] ?? 99));

    // Issue details for the header (baggage + maintenance incidents)
    let issue = null;
    if (incident.entityType === "BaggageIssue") {
      issue = await BaggageIssue.findById(incident.entityId)
        .populate("flight", "flightNumber origin destination")
        .populate("luggage", "luggageTag")
        .populate("reportedBy", "name");
    } else if (incident.entityType === "MaintenanceIssue") {
      issue = await MaintenanceIssue.findById(incident.entityId)
        .populate("flight", "flightNumber origin destination")
        .populate("reportedBy", "name");
    }
    if (issue) issue = { ...issue.toObject(), kind: incident.entityType };

    res.status(200).json({ success: true, data: { incident, issue, items } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getIncidents, getTimeline, summarise };