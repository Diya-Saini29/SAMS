const Luggage = require("../models/Luggage");
const { hiddenFieldsFor } = require("../config/permissions");
const { recordAudit, changes } = require("../services/auditService");
const pickFields = require("../utils/pickFields");

// Fields recorded in the audit trail (SRS FR-7.2)
const LUGGAGE_FIELDS = ["luggageTag", "passengerName", "flight", "weight", "status", "location", "passenger"];

// e.g. "-passengerName -passenger" for Flight Ops (they get a summary only)
const hiddenSelect = (req) => hiddenFieldsFor(req.user, "luggage").map((f) => `-${f}`).join(" ");

// Create luggage
const createLuggage = async (req, res) => {
  try {
    // Only real luggage fields — no _id, createdAt or "$" operators from the client
    const luggage = await Luggage.create(pickFields(req.body, LUGGAGE_FIELDS));

    await recordAudit({
      user: req.user,
      action: "LUGGAGE_CREATED",
      entityType: "Luggage",
      entityId: luggage._id,
      after: changes({}, luggage, LUGGAGE_FIELDS).after,
    });

    res.status(201).json({
      success: true,
      message: "Luggage created successfully",
      data: luggage,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all luggage
const getLuggage = async (req, res) => {
  try {
    // Passengers (scope "own") only see bags linked to their account
    const filter = req.scope === "own" ? { passenger: req.user.id } : {};

    const luggage = await Luggage.find(filter)
      .select(hiddenSelect(req))
      .populate("flight", "flightNumber airline origin destination");

    res.status(200).json({
      success: true,
      count: luggage.length,
      data: luggage,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get luggage by ID
const getLuggageById = async (req, res) => {
  try {
    const luggage = await Luggage.findById(req.params.id).populate(
      "flight",
      "flightNumber airline origin destination"
    );

    // 404 (not 403) so a passenger can't tell whether another passenger's bag exists
    if (!luggage || (req.scope === "own" && String(luggage.passenger) !== String(req.user.id))) {
      return res.status(404).json({
        success: false,
        message: "Luggage not found",
      });
    }

    // Remove fields this user may not see (checked after the "own" check, which needs `passenger`)
    const data = luggage.toObject();
    hiddenFieldsFor(req.user, "luggage").forEach((f) => delete data[f]);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update luggage
const updateLuggage = async (req, res) => {
  try {
    const before = await Luggage.findById(req.params.id);
    const luggage = await Luggage.findByIdAndUpdate(
      req.params.id,
      pickFields(req.body, LUGGAGE_FIELDS), // only real luggage fields, no "$" operators
      {
        new: true,
        runValidators: true,
      }
    );

    if (!luggage) {
      return res.status(404).json({
        success: false,
        message: "Luggage not found",
      });
    }

    const diff = changes(before, luggage, LUGGAGE_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: "LUGGAGE_UPDATED",
        entityType: "Luggage",
        entityId: luggage._id,
        before: diff.before,
        after: diff.after,
      });
    }

    res.status(200).json({
      success: true,
      message: "Luggage updated successfully",
      data: luggage,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete luggage
const deleteLuggage = async (req, res) => {
  try {
    const luggage = await Luggage.findByIdAndDelete(req.params.id);

    if (!luggage) {
      return res.status(404).json({
        success: false,
        message: "Luggage not found",
      });
    }

    await recordAudit({
      user: req.user,
      action: "LUGGAGE_DELETED",
      entityType: "Luggage",
      entityId: luggage._id,
      before: changes(luggage, {}, LUGGAGE_FIELDS).before,
    });

    res.status(200).json({
      success: true,
      message: "Luggage deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createLuggage,
  getLuggage,
  getLuggageById,
  updateLuggage,
  deleteLuggage,
};