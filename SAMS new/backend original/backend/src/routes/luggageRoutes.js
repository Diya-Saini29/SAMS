const express = require("express");

const {
  createLuggage,
  getLuggage,
  getLuggageById,
  updateLuggage,
  deleteLuggage,
} = require("../controllers/luggageController");

const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");
const checkVersion = require("../middleware/checkVersion");
const Luggage = require("../models/Luggage");
const validateFlightRef = require("../middleware/validateFlightRef");

const router = express.Router();

// A badly formed :id answers 404 "Luggage not found" instead of a raw database error
router.param("id", validateId("Luggage"));

// Who may do what is defined in src/config/permissions.js ("luggage").
// checkVersion refuses a save if someone else changed the record first (SRS NFR-5, TC-15).
router.post("/", protect, authorize("luggage", "create"), validateFlightRef, createLuggage);
router.get("/", protect, authorize("luggage", "read"), getLuggage);
router.get("/:id", protect, authorize("luggage", "read"), getLuggageById);
router.put("/:id", protect, authorize("luggage", "update"), checkVersion(Luggage, "bag"), validateFlightRef, updateLuggage);
router.delete("/:id", protect, authorize("luggage", "delete"), deleteLuggage);

module.exports = router;