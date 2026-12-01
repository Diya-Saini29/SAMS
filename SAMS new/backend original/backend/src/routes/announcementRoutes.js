const express = require("express");
const {
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} = require("../controllers/announcementController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Announcement not found" instead of a raw database error
router.param("id", validateId("Announcement"));

// Staff management of announcements (the public sees published ones via /api/public/announcements)
router.get("/", protect, authorize("announcements", "read"), getAnnouncements);
router.post("/", protect, authorize("announcements", "create"), createAnnouncement);
router.put("/:id", protect, authorize("announcements", "update"), updateAnnouncement);
router.delete("/:id", protect, authorize("announcements", "delete"), deleteAnnouncement);

module.exports = router;