const mongoose = require("mongoose");

// Follow-up task for a department (SRS FR-5.6) with overdue escalation (SRS F8).
const actionItemSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: "OperationalEvent", required: true },
    ruleKey: { type: String, required: true },
    correlationId: { type: String, required: true, index: true },
    entityType: { type: String, default: null },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    department: { type: String, required: true, index: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    title: { type: String, required: true },
    details: { type: String, default: "" },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    status: { type: String, enum: ["Open", "In Progress", "Resolved"], default: "Open" },
    dueAt: { type: Date, default: null },
    resolution: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Overdue escalation (SRS F8): 0 = none, 1 = supervisor alerted, 2 = central admin alerted
    overdueAt: { type: Date, default: null },
    escalationLevel: { type: Number, default: 0 },
    escalatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One task per event per rule — reprocessing can't create duplicates
actionItemSchema.index({ event: 1, ruleKey: 1 }, { unique: true });

module.exports = mongoose.model("ActionItem", actionItemSchema);