const express = require("express");
const { getAuditLogs } = require("../controllers/auditLogController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

// Read only — audit entries are never edited or deleted (SRS FR-7.3)
router.get("/", protect, authorize("auditLogs", "read"), getAuditLogs);

module.exports = router;