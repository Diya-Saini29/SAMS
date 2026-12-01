const express = require("express");
const { getIssues, createIssue, updateIssue } = require("../controllers/maintenanceIssueController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Maintenance issue not found" instead of a raw database error
router.param("id", validateId("Maintenance issue"));

router.get("/", protect, authorize("maintenanceIssues", "read"), getIssues);
router.post("/", protect, authorize("maintenanceIssues", "create"), createIssue);
router.patch("/:id", protect, authorize("maintenanceIssues", "update"), updateIssue);

module.exports = router;