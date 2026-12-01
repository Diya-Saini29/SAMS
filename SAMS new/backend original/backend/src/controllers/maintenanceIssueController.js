/**
 * Maintenance issues (SRS Table 2.3, Table 3.8).
 * Maintenance reports equipment / facility problems. If a gate is affected,
 * Flight Operations + Ground Transport are alerted and Flight Ops gets a task (via impact rules).
 */
const mongoose = require("mongoose");
const MaintenanceIssue = require("../models/MaintenanceIssue");
const Flight = require("../models/Flight");
const { emitEvent } = require("../services/eventService");
const { recordAudit, changes } = require("../services/auditService");

const ISSUE_FIELDS = ["status", "severity", "description", "resolution", "gate", "location", "equipment"];
const clean = (v) => (v === undefined ? undefined : String(v || "").trim());

const populateIssue = (q) =>
  q.populate("flight", "flightNumber origin destination departureTime gate status").populate("reportedBy", "name");

const eventPayload = (issue, flight) => ({
  equipment: issue.equipment,
  location: issue.location,
  gate: issue.gate || null,
  severity: issue.severity,
  flightNumber: flight?.flightNumber || null,
  description: String(issue.description || "").slice(0, 140),
  resolution: String(issue.resolution || "").slice(0, 140),
});

// GET /api/maintenance-issues
const getIssues = async (req, res) => {
  try {
    const issues = await populateIssue(MaintenanceIssue.find().sort({ createdAt: -1 }));
    res.status(200).json({ success: true, count: issues.length, data: issues });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/maintenance-issues  body: { equipment, location, gate?, flight?, description, severity }
const createIssue = async (req, res) => {
  try {
    const { equipment, location, gate, flight: flightId, description, severity } = req.body || {};

    let flight = null;
    if (flightId) {
      if (!mongoose.Types.ObjectId.isValid(String(flightId))) {
        return res.status(400).json({ success: false, message: "Invalid flight selected" });
      }
      flight = await Flight.findById(flightId);
      if (!flight) return res.status(400).json({ success: false, message: "Selected flight does not exist" });
    }

    const issue = await MaintenanceIssue.create({
      equipment: clean(equipment),
      location: clean(location),
      gate: clean(gate) || null,
      flight: flight ? flight._id : null,
      description: clean(description),
      severity,
      reportedBy: req.user.id,
    });

    await recordAudit({
      user: req.user,
      action: "ISSUE_REPORTED",
      entityType: "MaintenanceIssue",
      entityId: issue._id,
      after: { equipment: issue.equipment, location: issue.location, gate: issue.gate, flight: flight?.flightNumber || null, severity: issue.severity },
    });

    await emitEvent({
      eventType: "MAINTENANCE_ISSUE_REPORTED",
      entityType: "MaintenanceIssue",
      entityId: issue._id,
      actor: req.user.id,
      department: req.user.department,
      correlationId: `MaintenanceIssue:${issue._id}`,
      payload: eventPayload(issue, flight),
    });

    res.status(201).json({ success: true, message: "Maintenance issue reported", data: await populateIssue(MaintenanceIssue.findById(issue._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// PATCH /api/maintenance-issues/:id  body: { status?, severity?, description?, resolution?, gate?, location?, equipment? }
const updateIssue = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: "Maintenance issue not found" });
    }
    const issue = await MaintenanceIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ success: false, message: "Maintenance issue not found" });

    const body = req.body || {};
    const wasResolved = issue.status === "Resolved";
    const snapshot = issue.toObject();

    if (body.status === "Resolved" && !String(body.resolution ?? issue.resolution ?? "").trim()) {
      return res.status(400).json({ success: false, message: "Add a resolution note before resolving" });
    }

    for (const f of ["severity", "status"]) if (body[f] !== undefined) issue[f] = body[f];
    for (const f of ["description", "resolution", "location", "equipment"]) if (body[f] !== undefined) issue[f] = clean(body[f]);
    if (body.gate !== undefined) issue.gate = clean(body.gate) || null;
    if (issue.status === "Resolved" && !wasResolved) issue.resolvedAt = new Date();
    if (issue.status !== "Resolved") issue.resolvedAt = null;

    await issue.save();

    const justResolved = issue.status === "Resolved" && !wasResolved;
    const diff = changes(snapshot, issue, ISSUE_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: justResolved ? "ISSUE_RESOLVED" : "ISSUE_UPDATED",
        entityType: "MaintenanceIssue",
        entityId: issue._id,
        before: diff.before,
        after: diff.after,
      });
    }

    if (justResolved) {
      const flight = issue.flight ? await Flight.findById(issue.flight) : null;
      await emitEvent({
        eventType: "MAINTENANCE_ISSUE_RESOLVED",
        entityType: "MaintenanceIssue",
        entityId: issue._id,
        actor: req.user.id,
        department: req.user.department,
        correlationId: `MaintenanceIssue:${issue._id}`,
        payload: eventPayload(issue, flight),
      });
    }

    res.status(200).json({ success: true, message: "Maintenance issue updated", data: await populateIssue(MaintenanceIssue.findById(issue._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getIssues, createIssue, updateIssue };