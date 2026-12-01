const express = require("express");

const {
  createVisitor,
  getVisitors,
  getVisitorById,
  updateVisitor,
  deleteVisitor,
} = require("../controllers/visitorController");

const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Visitor not found" instead of a raw database error
router.param("id", validateId("Visitor"));

// Who may do what is defined in src/config/permissions.js ("visitors")
router.post("/", protect, authorize("visitors", "create"), createVisitor);
router.get("/", protect, authorize("visitors", "read"), getVisitors);
router.get("/:id", protect, authorize("visitors", "read"), getVisitorById);
router.put("/:id", protect, authorize("visitors", "update"), updateVisitor);
router.delete("/:id", protect, authorize("visitors", "delete"), deleteVisitor);

module.exports = router;