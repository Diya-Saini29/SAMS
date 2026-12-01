const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const OperationalEvent = require("../models/OperationalEvent");
const { recipientKeysFor } = require("../services/eventService");
const { recordAudit } = require("../services/auditService");

// Only the signed-in user's own / department / role notifications (SRS FR-5.5)
const mine = (req) => ({ recipientKey: { $in: recipientKeysFor(req.user) } });

// GET /api/notifications?status=unacknowledged&limit=50
const getNotifications = async (req, res) => {
  try {
    const filter = mine(req);
    if (req.query.status === "unacknowledged") filter.acknowledgedAt = null;
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const rows = await Notification.find(filter)
      .populate("acknowledgedBy", "name")
      .sort({ createdAt: -1 })
      .limit(limit);
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/notifications/unread-count  (polled by the bell every 30 s)
const unreadCount = async (req, res) => {
  try {
    const count = await Notification.countDocuments({ ...mine(req), acknowledgedAt: null });
    res.status(200).json({ success: true, count });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/notifications/:id/acknowledge
// Acknowledging only marks it "seen" — it does NOT resolve tasks or incidents (SRS FR-5.4)
const acknowledge = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    const n = await Notification.findOne({ _id: req.params.id, ...mine(req) });
    if (!n) return res.status(404).json({ success: false, message: "Notification not found" });

    if (!n.acknowledgedAt) {
      await Notification.updateOne({ _id: n._id }, { acknowledgedAt: new Date(), acknowledgedBy: req.user.id });
      const event = await OperationalEvent.findById(n.event).select("correlationId");
      await recordAudit({
        user: req.user,
        action: "NOTIFICATION_ACKNOWLEDGED",
        entityType: "Notification",
        entityId: n._id,
        correlationId: event?.correlationId,
        note: n.title,
      });
    }
    res.status(200).json({ success: true, message: "Notification acknowledged" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getNotifications, unreadCount, acknowledge };