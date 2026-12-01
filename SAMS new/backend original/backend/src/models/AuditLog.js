const mongoose = require("mongoose");

// Who did what, to which record, and when (SRS FR-7.2). Append-only (SRS FR-7.3).
const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, default: "System" }, // kept even if the user is renamed later
    actorRole: { type: String, default: null },
    department: { type: String, default: null },
    action: { type: String, required: true, index: true }, // e.g. FLIGHT_UPDATED, TASK_ASSIGNED
    entityType: { type: String, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    correlationId: { type: String, index: true }, // links the entry to an incident timeline
    before: { type: Object, default: null }, // only the fields that changed
    after: { type: Object, default: null },
    note: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// ---- Append-only: existing entries can never be edited or deleted through the app ----
const blocked = function () {
  throw new Error("Audit logs are append-only");
};
[
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findOneAndReplace",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
].forEach((op) => auditLogSchema.pre(op, { query: true, document: false }, blocked));

auditLogSchema.pre("save", function () {
  if (!this.isNew) throw new Error("Audit logs are append-only");
});

module.exports = mongoose.model("AuditLog", auditLogSchema);