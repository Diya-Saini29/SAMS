const express = require("express");
const { getFlightSummaries, getUpdates, sendUpdate } = require("../controllers/passengerUpdateController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

router.get("/flights", protect, authorize("passengerUpdates", "read"), getFlightSummaries);
router.get("/", protect, authorize("passengerUpdates", "read"), getUpdates);
router.post("/", protect, authorize("passengerUpdates", "create"), sendUpdate);

module.exports = router;