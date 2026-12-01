const mongoose = require("mongoose");

// In-app message (SRS FR-5.3 – FR-5.5). Separate from tasks: acknowledging does NOT complete a task.
const notificationSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: "OperationalEvent", required: true },
    // Who gets it: "user:<id>", "dept:<CODE>" or "role:<role>"
    recipientKey: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    entityType: { type: String, default: null },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    level: { type: String, enum: ["info", "warn", "danger"], default: "info" },
    acknowledgedAt: { type: Date, default: null },
    acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

// One notification per event per recipient — reprocessing can't create duplicates (SRS TC-07)
notificationSchema.index({ event: 1, recipientKey: 1 }, { unique: true });

module.exports = mongoose.model("Notification", notificationSchema);