const Staff = require("../models/Staff");
const pickFields = require("../utils/pickFields");
const { recordAudit, changes } = require("../services/auditService");

// The only fields a client may send (no _id, timestamps or "$" operators)
const STAFF_FIELDS = ["employeeId", "name", "department", "role", "contactNumber", "shift", "status"];

// Create staff
const createStaff = async (req, res) => {
  try {
    const staff = await Staff.create(pickFields(req.body, STAFF_FIELDS));

    // Audit trail (SRS FR-7.2)
    await recordAudit({
      user: req.user,
      action: "STAFF_CREATED",
      entityType: "Staff",
      entityId: staff._id,
      after: changes({}, staff, STAFF_FIELDS).after,
    });

    res.status(201).json({
      success: true,
      message: "Staff created successfully",
      data: staff,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all staff
const getStaff = async (req, res) => {
  try {
    const staff = await Staff.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: staff.length,
      data: staff,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get staff by ID
const getStaffById = async (req, res) => {
  try {
    const staff = await Staff.findById(req.params.id);

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    res.status(200).json({
      success: true,
      data: staff,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Update staff
const updateStaff = async (req, res) => {
  try {
    const before = await Staff.findById(req.params.id);
    const staff = await Staff.findByIdAndUpdate(
      req.params.id,
      pickFields(req.body, STAFF_FIELDS),
      {
        new: true,
        runValidators: true,
      }
    );

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    // Audit trail: only the fields that changed (SRS FR-7.2)
    const diff = changes(before, staff, STAFF_FIELDS);
    if (diff.changed) {
      await recordAudit({
        user: req.user,
        action: "STAFF_UPDATED",
        entityType: "Staff",
        entityId: staff._id,
        before: diff.before,
        after: diff.after,
      });
    }

    res.status(200).json({
      success: true,
      message: "Staff updated successfully",
      data: staff,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete staff
const deleteStaff = async (req, res) => {
  try {
    const staff = await Staff.findByIdAndDelete(req.params.id);

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    await recordAudit({
      user: req.user,
      action: "STAFF_DELETED",
      entityType: "Staff",
      entityId: staff._id,
      before: changes(staff, {}, STAFF_FIELDS).before,
    });

    res.status(200).json({
      success: true,
      message: "Staff deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  createStaff,
  getStaff,
  getStaffById,
  updateStaff,
  deleteStaff,
};