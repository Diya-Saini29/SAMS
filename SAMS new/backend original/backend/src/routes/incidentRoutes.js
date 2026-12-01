const express = require("express");
const { getIncidents, getTimeline } = require("../controllers/incidentController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

router.get("/", protect, authorize("incidents", "read"), getIncidents);
router.get("/:key/timeline", protect, authorize("incidents", "read"), getTimeline);

module.exports = router;