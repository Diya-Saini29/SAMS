const express = require("express");

const {
  createTransportation,
  getTransportation,
  getTransportationById,
  updateTransportation,
  deleteTransportation,
} = require("../controllers/transportationController");

const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");
const checkVersion = require("../middleware/checkVersion");
const Transportation = require("../models/Transportation");
const validateFlightRef = require("../middleware/validateFlightRef");

const router = express.Router();

// A badly formed :id answers 404 "Transportation record not found" instead of a raw database error
router.param("id", validateId("Transportation record"));

// Who may do what is defined in src/config/permissions.js ("transportation").
// checkVersion refuses a save if someone else changed the record first (SRS NFR-5, TC-15).
router.post("/", protect, authorize("transportation", "create"), validateFlightRef, createTransportation);
router.get("/", protect, authorize("transportation", "read"), getTransportation);
router.get("/:id", protect, authorize("transportation", "read"), getTransportationById);
router.put("/:id", protect, authorize("transportation", "update"), checkVersion(Transportation, "transport record"), validateFlightRef, updateTransportation);
router.delete("/:id", protect, authorize("transportation", "delete"), deleteTransportation);

module.exports = router;