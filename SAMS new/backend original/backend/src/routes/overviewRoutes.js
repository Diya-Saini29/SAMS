const express = require("express");
const { getOverview } = require("../controllers/overviewController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

// Central / Super Admin only (SRS FR-9.3)
router.get("/", protect, authorize("overview", "read"), getOverview);

module.exports = router;