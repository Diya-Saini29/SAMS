const mongoose = require("mongoose");

// Maps an event to who is notified and which task is created (SRS FR-5.2, Table 3.8)
const impactRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    eventType: { type: String, required: true, index: true },
    conditions: {
      minSeverity: { type: String, default: null },
      requiresGate: { type: Boolean, default: false }, // only when the event names a gate (maintenance)
    },
    recipients: [{ type: String }], // "dept:BAGGAGE", "role:central_admin"
    notifyPassengers: { type: Boolean, default: false },
    action: {
      department: { type: String, default: null },
      title: { type: String, default: null },
      dueMinutes: { type: Number, default: 60 },
      priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ImpactRule", impactRuleSchema);