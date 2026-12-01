const Flight = require("../models/Flight");
const Luggage = require("../models/Luggage");
const Transportation = require("../models/Transportation");
const { recordAudit, changes } = require("../services/auditService");
const { FLIGHT_FIELDS, flightEvents, applyFlightUpdate, applyFlightDelete } = require("../services/applyChanges");
const { flightChange, createChangeRequest, recordUrgentChange } = require("../services/changeRequestService");
const { canUseUrgent } = require("../config/approvals");
const pickFields = require("../utils/pickFields");

// Create a new flight
const createFlight = async (req, res) => {
  try {
        // Only real flight fields — no _id, createdAt or "$" operators from the client
    const flight = await Flight.create(pickFields(req.body, FLIGHT_FIELDS));

    await recordAudit({
      user: req.user,
      action: "FLIGHT_CREATED",
      entityType: "Flight",
      entityId: flight._id,
      after: changes({}, flight, FLIGHT_FIELDS).after,
    });

    res.status(201).json({
      success: true,
      message: "Flight created successfully",
      data: flight,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all flights
const getFlights = async (req, res) => {
  try {
    const flights = await Flight.find().sort({ departureTime: 1 });

    res.status(200).json({
      success: true,
      count: flights.length,
      data: flights,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get one flight
const getFlightById = async (req, res) => {
  try {
    const flight = await Flight.findById(req.params.id);

    if (!flight) {
      return res.status(404).json({
        success: false,
        message: "Flight not found",
      });
    }

    res.status(200).json({
      success: true,
      data: flight,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Update a flight
// Routine changes apply now (FR-6.1). Cancelling, or moving departure by > 60 min, becomes a
// change request (FR-6.2) unless a permitted supervisor uses the urgent path (FR-6.4).
const updateFlight = async (req, res) => {
  try {
    const before = await Flight.findById(req.params.id);
    if (!before) {
      return res.status(404).json({ success: false, message: "Flight not found" });
    }

        // Only real flight fields. Without this, { "$set": { status: "Cancelled" } } would
    // skip the approval check below and cancel the flight directly (SRS F6, TC-09).
    const { urgentReason: rawReason } = req.body || {};
    const updates = pickFields(req.body, FLIGHT_FIELDS);
    const { type, changes, current, summary } = flightChange(before, updates);

    if (type && req.user.role !== "super_admin") {
      const request = { type, entityType: "Flight", entity: before, summary, changes, current, user: req.user };
      const urgentReason = String(rawReason || "").trim();

      if (urgentReason) {
        if (!canUseUrgent(req.user, type)) {
          return res.status(403).json({ success: false, message: "You are not allowed to apply this change urgently" });
        }
        const result = await applyFlightUpdate({ flightId: before._id, updates: changes, user: req.user, note: `Urgent: ${urgentReason}` });
        if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
        await recordUrgentChange({ ...request, reason: urgentReason });
        return res.status(200).json({
          success: true,
          urgent: true,
          message: "Urgent change applied. Central Administration will review it.",
          data: result.data,
        });
      }

      const created = await createChangeRequest(request);
      if (!created.ok) return res.status(created.status).json({ success: false, message: created.message });
      return res.status(202).json({
        success: true,
        pending: true,
        message: `Sent for approval: ${summary}. The flight stays unchanged until approved.`,
        data: created.data,
      });
    }

    const result = await applyFlightUpdate({ flightId: before._id, updates, user: req.user });
    if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });

    res.status(200).json({
      success: true,
      message: "Flight updated successfully",
      data: result.data,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete a flight — always a sensitive change (needs approval, except for super admin)
const deleteFlight = async (req, res) => {
  try {
    const flight = await Flight.findById(req.params.id);
    if (!flight) {
      return res.status(404).json({ success: false, message: "Flight not found" });
    }

    // Same linked-record check up front, so nobody waits for an approval that can't be applied
    const [bags, rides] = await Promise.all([
      Luggage.countDocuments({ flight: flight._id }),
      Transportation.countDocuments({ flight: flight._id }),
    ]);
    if (bags || rides) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete: ${bags} luggage and ${rides} transport record(s) are linked to this flight. Mark it Cancelled instead.`,
      });
    }

    if (req.user.role === "super_admin") {
      const result = await applyFlightDelete({ flightId: flight._id, user: req.user });
      if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
      return res.status(200).json({ success: true, message: "Flight deleted successfully" });
    }

    const created = await createChangeRequest({
      type: "FLIGHT_DELETE",
      entityType: "Flight",
      entity: flight,
      summary: `Delete flight ${flight.flightNumber}`,
      changes: { deleted: true },
      current: { flightNumber: flight.flightNumber, status: flight.status },
      user: req.user,
    });
    if (!created.ok) return res.status(created.status).json({ success: false, message: created.message });

    res.status(202).json({
      success: true,
      pending: true,
      message: `Delete request for ${flight.flightNumber} sent for approval.`,
      data: created.data,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createFlight,
  getFlights,
  getFlightById,
  updateFlight,
  deleteFlight,
  flightEvents,
};