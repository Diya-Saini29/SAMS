const express = require("express");
const { getJourneys, createJourney, updateJourney, deleteJourney } = require("../controllers/journeyController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

router.get("/", protect, authorize("journeys", "read"), getJourneys);
router.post("/", protect, authorize("journeys", "create"), createJourney);
router.patch("/:id", protect, authorize("journeys", "update"), updateJourney);
router.delete("/:id", protect, authorize("journeys", "delete"), deleteJourney);

module.exports = router;