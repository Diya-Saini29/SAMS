const Visitor = require("../models/Visitor");
const pickFields = require("../utils/pickFields");
const { recordAudit, changes } = require("../services/auditService");

// The only fields a client may send (no _id, timestamps or "$" operators)
const VISITOR_FIELDS = ["visitorName", "contactNumber", "purpose", "personToVisit", "passId", "passValidFrom", "passValidUntil", "status"];

// Register a new visitor
const createVisitor = async (req, res) => {
  try {
    const visitor = await Visitor.create(pickFields(req.body, VISITOR_FIELDS));

    // Audit trail (SRS FR-7.2)
    await recordAudit({
      user: req.user,
      action: "VISITOR_CREATED",
      entityType: "Visitor",
      entityId: visitor._id,
      after: changes({}, visitor, VISITOR_FIELDS).after,
    });

    res.status(201).json({
      success: true,
      message: "Visitor registered successfully",
      data: visitor,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all visitors
const getVisitors = async (req, res) => {
  try {
    const visitors = await Visitor.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: visitors.length,
      data: visitors,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get one visitor
const getVisitorById = async (req, res) => {
  try {
    const visitor = await Visitor.findById(req.params.id);

    if (!visitor) {
      return res.status(404).json({
        success: false,
        message: "Visitor not found",
      });
    }

    res.status(200).json({
      success: true,
      data: visitor,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Update visitor
const updateVisitor = async (req, res) => {
  try {
    const before = await Visitor.findById(req.params.id);
    const visitor = await Visitor.findByIdAndUpdate(
      req.params.id,
      pickFields(req.body, VISITOR_FIELDS),
      {
        new: true,
        runValidators: true,
      }
    );

    if (!visitor) {
      return res.status(404).json({
        success: false,
        message: "Visitor not found",
      });
    }

    // Audit trail: only the fields that changed (SRS FR-7.2)
    const diff = changes(before, visitor, VISITOR_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: "VISITOR_UPDATED",
        entityType: "Visitor",
        entityId: visitor._id,
        before: diff.before,
        after: diff.after,
      });
    }

    res.status(200).json({
      success: true,
      message: "Visitor updated successfully",
      data: visitor,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete visitor
const deleteVisitor = async (req, res) => {
  try {
    const visitor = await Visitor.findByIdAndDelete(req.params.id);

    if (!visitor) {
      return res.status(404).json({
        success: false,
        message: "Visitor not found",
      });
    }

    await recordAudit({
      user: req.user,
      action: "VISITOR_DELETED",
      entityType: "Visitor",
      entityId: visitor._id,
      before: changes(visitor, {}, VISITOR_FIELDS).before,
    });

    res.status(200).json({
      success: true,
      message: "Visitor deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createVisitor,
  getVisitors,
  getVisitorById,
  updateVisitor,
  deleteVisitor,
};