const express = require("express");
const { getNotifications, unreadCount, acknowledge } = require("../controllers/notificationController");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

// Every signed-in user has an inbox; the controller limits it to their own notifications
router.get("/", protect, getNotifications);
router.get("/unread-count", protect, unreadCount);
router.post("/:id/acknowledge", protect, acknowledge);

module.exports = router;