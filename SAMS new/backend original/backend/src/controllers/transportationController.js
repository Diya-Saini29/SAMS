const Transportation = require("../models/Transportation");
const { emitEvent } = require("../services/eventService");
const { recordAudit, changes } = require("../services/auditService");
const { TRANSPORT_FIELDS, applyTransportDelete } = require("../services/applyChanges");
const { createChangeRequest } = require("../services/changeRequestService");
const pickFields = require("../utils/pickFields");

// Create transportation
const createTransportation = async (req, res) => {
  try {
    // Only real transport fields — no _id, createdAt or "$" operators from the client
    const transportation = await Transportation.create(pickFields(req.body, TRANSPORT_FIELDS));

    await recordAudit({
      user: req.user,
      action: "TRANSPORT_CREATED",
      entityType: "Transportation",
      entityId: transportation._id,
      after: changes({}, transportation, TRANSPORT_FIELDS).after,
    });

    res.status(201).json({
      success: true,
      message: "Transportation scheduled successfully",
      data: transportation,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all transportation records
const getTransportation = async (req, res) => {
  try {
    const transportation = await Transportation.find()
      .populate(
        "flight",
        "flightNumber airline origin destination departureTime arrivalTime"
      )
      .sort({ scheduledTime: 1 });

    res.status(200).json({
      success: true,
      count: transportation.length,
      data: transportation,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get one transportation record
const getTransportationById = async (req, res) => {
  try {
    const transportation = await Transportation.findById(
      req.params.id
    ).populate(
      "flight",
      "flightNumber airline origin destination departureTime arrivalTime"
    );

    if (!transportation) {
      return res.status(404).json({
        success: false,
        message: "Transportation record not found",
      });
    }

    res.status(200).json({
      success: true,
      data: transportation,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Update transportation
const updateTransportation = async (req, res) => {
  try {
    const before = await Transportation.findById(req.params.id);

    const transportation = await Transportation.findByIdAndUpdate(
      req.params.id,
      pickFields(req.body, TRANSPORT_FIELDS), // only real transport fields, no "$" operators
      {
        new: true,
        runValidators: true,
      }
    ).populate(
      "flight",
      "flightNumber airline origin destination departureTime arrivalTime"
    );

    if (!transportation) {
      return res.status(404).json({
        success: false,
        message: "Transportation record not found",
      });
    }

    // Audit trail (SRS FR-7.2)
    const diff = changes(before, transportation, TRANSPORT_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: "TRANSPORT_UPDATED",
        entityType: "Transportation",
        entityId: transportation._id,
        before: diff.before,
        after: diff.after,
      });
    }

    // A cancelled service is a transport disruption (SRS FR-3.7, Table 3.8)
    if (before && before.status !== "Cancelled" && transportation.status === "Cancelled") {
      await emitEvent({
        eventType: "TRANSPORT_DISRUPTED",
        entityType: "Transportation",
        entityId: transportation._id,
        actor: req.user?.id,
        department: req.user?.department,
        correlationId: `Transportation:${transportation._id}`,
        payload: {
          flightNumber: transportation.flight?.flightNumber,
          vehicleType: transportation.vehicleType,
          route: transportation.route,
        },
      });
    }

    res.status(200).json({
      success: true,
      message: "Transportation updated successfully",
      data: transportation,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete transportation — a sensitive change: needs approval (Central Admin or the
// Ground Transport supervisor by delegation), except for super admin (SRS F6)
const deleteTransportation = async (req, res) => {
  try {
    const transportation = await Transportation.findById(req.params.id);

    if (!transportation) {
      return res.status(404).json({
        success: false,
        message: "Transportation record not found",
      });
    }

    if (req.user.role === "super_admin") {
      const result = await applyTransportDelete({ transportId: transportation._id, user: req.user });
      if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
      return res.status(200).json({ success: true, message: "Transportation deleted successfully" });
    }

    const created = await createChangeRequest({
      type: "TRANSPORT_DELETE",
      entityType: "Transportation",
      entity: transportation,
      summary: `Delete transport ${transportation.vehicleNumber} (${transportation.route})`,
      changes: { deleted: true },
      current: { vehicleNumber: transportation.vehicleNumber, route: transportation.route, status: transportation.status },
      user: req.user,
    });
    if (!created.ok) return res.status(created.status).json({ success: false, message: created.message });

    res.status(202).json({
      success: true,
      pending: true,
      message: `Delete request for ${transportation.vehicleNumber} sent for approval.`,
      data: created.data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createTransportation,
  getTransportation,
  getTransportationById,
  updateTransportation,
  deleteTransportation,
};