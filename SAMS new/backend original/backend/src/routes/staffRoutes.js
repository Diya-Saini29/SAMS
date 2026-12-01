const express = require("express");

const {
  createStaff,
  getStaff,
  getStaffById,
  updateStaff,
  deleteStaff,
} = require("../controllers/staffController");

const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Staff member not found" instead of a raw database error
router.param("id", validateId("Staff member"));

// Who may do what is defined in src/config/permissions.js ("staff")
router.post("/", protect, authorize("staff", "create"), createStaff);
router.get("/", protect, authorize("staff", "read"), getStaff);
router.get("/:id", protect, authorize("staff", "read"), getStaffById);
router.put("/:id", protect, authorize("staff", "update"), updateStaff);
router.delete("/:id", protect, authorize("staff", "delete"), deleteStaff);

module.exports = router;