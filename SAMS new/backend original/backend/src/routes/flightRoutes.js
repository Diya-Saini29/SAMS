const express = require("express");

const {
  createFlight,
  getFlights,
  getFlightById,
  updateFlight,
  deleteFlight,
} = require("../controllers/flightController");

const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");
const checkVersion = require("../middleware/checkVersion");
const Flight = require("../models/Flight");

const router = express.Router();

// A badly formed :id answers 404 "Flight not found" instead of a raw database error
router.param("id", validateId("Flight"));

// Who may do what is defined in src/config/permissions.js ("flights").
// checkVersion refuses a save if someone else changed the record first (SRS NFR-5, TC-15).
router.post("/", protect, authorize("flights", "create"), createFlight);
router.get("/", protect, authorize("flights", "read"), getFlights);
router.get("/:id", protect, authorize("flights", "read"), getFlightById);
router.put("/:id", protect, authorize("flights", "update"), checkVersion(Flight, "flight"), updateFlight);
router.delete("/:id", protect, authorize("flights", "delete"), deleteFlight);

module.exports = router;