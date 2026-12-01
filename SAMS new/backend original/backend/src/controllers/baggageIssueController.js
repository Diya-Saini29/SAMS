const mongoose = require("mongoose");
const BaggageIssue = require("../models/BaggageIssue");
const Flight = require("../models/Flight");
const Luggage = require("../models/Luggage");
const { emitEvent } = require("../services/eventService");
const { recordAudit, changes } = require("../services/auditService");

const ISSUE_FIELDS = ["status", "severity", "description", "resolution"];

const populateIssue = (q) =>
  q
    .populate("flight", "flightNumber origin destination departureTime status")
    .populate("luggage", "luggageTag status")
    .populate("reportedBy", "name");

// GET /api/baggage-issues
const getIssues = async (req, res) => {
  try {
    const issues = await populateIssue(BaggageIssue.find().sort({ createdAt: -1 }));
    res.status(200).json({ success: true, count: issues.length, data: issues });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/baggage-issues  body: { flight, luggage?, description, severity }
const createIssue = async (req, res) => {
  try {
    const { flight: flightId, luggage: luggageId, description, severity } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(String(flightId || ""))) {
      return res.status(400).json({ success: false, message: "A valid flight must be selected" });
    }
    const flight = await Flight.findById(flightId);
    if (!flight) return res.status(400).json({ success: false, message: "Selected flight does not exist" });

    let bag = null;
    if (luggageId) {
      if (!mongoose.Types.ObjectId.isValid(String(luggageId))) {
        return res.status(400).json({ success: false, message: "Invalid luggage selected" });
      }
      bag = await Luggage.findById(luggageId);
      if (!bag || String(bag.flight) !== String(flight._id)) {
        return res.status(400).json({ success: false, message: "Selected bag is not on this flight" });
      }
    }

    const issue = await BaggageIssue.create({
      flight: flight._id,
      luggage: bag ? bag._id : null,
      description,
      severity,
      reportedBy: req.user.id,
    });

    // Audit trail (SRS FR-7.2)
    await recordAudit({
      user: req.user,
      action: "ISSUE_REPORTED",
      entityType: "BaggageIssue",
      entityId: issue._id,
      after: { flight: flight.flightNumber, bag: bag?.luggageTag || null, severity: issue.severity, description: issue.description },
    });

    // Event → impact rules → notifications + tasks (SRS 2.6 workflow)
    await emitEvent({
      eventType: "BAGGAGE_ISSUE_REPORTED",
      entityType: "BaggageIssue",
      entityId: issue._id,
      actor: req.user.id,
      department: req.user.department,
      correlationId: `BaggageIssue:${issue._id}`,
      payload: {
        flightId: null, // passengers are told only if it's THEIR bag (passengerId below)
        flightNumber: flight.flightNumber,
        severity: issue.severity,
        tag: bag?.luggageTag || null,
        passengerId: bag?.passenger || null,
        description: String(description || "").slice(0, 140),
      },
    });

    res.status(201).json({ success: true, message: "Baggage issue reported", data: await populateIssue(BaggageIssue.findById(issue._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// PATCH /api/baggage-issues/:id  body: { status?, severity?, description?, resolution? }
const updateIssue = async (req, res) => {
  try {
    const issue = await BaggageIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ success: false, message: "Baggage issue not found" });

    const { status, severity, description, resolution } = req.body || {};
    const wasResolved = issue.status === "Resolved";
    const snapshot = issue.toObject();

    if (status === "Resolved" && !String(resolution ?? issue.resolution ?? "").trim()) {
      return res.status(400).json({ success: false, message: "Add a resolution note before resolving" });
    }

    if (severity !== undefined) issue.severity = severity;
    if (description !== undefined) issue.description = description;
    if (resolution !== undefined) issue.resolution = resolution;
    if (status !== undefined) issue.status = status;
    if (issue.status === "Resolved" && !wasResolved) issue.resolvedAt = new Date();
    if (issue.status !== "Resolved") issue.resolvedAt = null;

    await issue.save();

    // Audit trail: only the fields that changed (SRS FR-7.2)
    const diff = changes(snapshot, issue, ISSUE_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: issue.status === "Resolved" && !wasResolved ? "ISSUE_RESOLVED" : "ISSUE_UPDATED",
        entityType: "BaggageIssue",
        entityId: issue._id,
        before: diff.before,
        after: diff.after,
      });
    }

    if (issue.status === "Resolved" && !wasResolved) {
      const [flight, bag] = await Promise.all([
        Flight.findById(issue.flight),
        issue.luggage ? Luggage.findById(issue.luggage) : null,
      ]);
      await emitEvent({
        eventType: "BAGGAGE_ISSUE_RESOLVED",
        entityType: "BaggageIssue",
        entityId: issue._id,
        actor: req.user.id,
        department: req.user.department,
        correlationId: `BaggageIssue:${issue._id}`,
        payload: {
          flightNumber: flight?.flightNumber,
          tag: bag?.luggageTag || null,
          passengerId: bag?.passenger || null,
          resolution: String(issue.resolution).slice(0, 140),
        },
      });
    }

    res.status(200).json({ success: true, message: "Baggage issue updated", data: await populateIssue(BaggageIssue.findById(issue._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getIssues, createIssue, updateIssue };