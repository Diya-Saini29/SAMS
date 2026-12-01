const express = require("express");
const { getIssues, createIssue, updateIssue } = require("../controllers/baggageIssueController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Baggage issue not found" instead of a raw database error
router.param("id", validateId("Baggage issue"));

router.get("/", protect, authorize("baggageIssues", "read"), getIssues);
router.post("/", protect, authorize("baggageIssues", "create"), createIssue);
router.patch("/:id", protect, authorize("baggageIssues", "update"), updateIssue);

module.exports = router;