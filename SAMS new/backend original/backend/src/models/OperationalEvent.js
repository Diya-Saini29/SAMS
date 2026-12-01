const mongoose = require("mongoose");

// A persisted record that something significant happened (SRS FR-5.1)
const operationalEventSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true, index: true }, // e.g. FLIGHT_DELAYED
    entityType: { type: String, required: true }, // e.g. Flight, BaggageIssue
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    department: { type: String, default: null },
    payload: { type: Object, default: {} }, // minimal display fields only — no personal data
    correlationId: { type: String, required: true, index: true }, // groups events of one incident
    // Recovery (SRS FR-5.7): unprocessed events are retried by a background job
    processed: { type: Boolean, default: false, index: true },
    processedAt: { type: Date, default: null },
    processingError: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("OperationalEvent", operationalEventSchema);