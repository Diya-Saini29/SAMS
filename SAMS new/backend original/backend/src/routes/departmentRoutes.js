const express = require("express");
const protect = require("../middleware/authMiddleware");
const Department = require("../models/Department");
const { DEPARTMENTS } = require("../config/departments");

const router = express.Router();

// List departments (falls back to the config list if not seeded yet)
router.get("/", protect, async (req, res) => {
  try {
    const rows = await Department.find().sort({ name: 1 });
    res.status(200).json({ success: true, data: rows.length ? rows : DEPARTMENTS });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;