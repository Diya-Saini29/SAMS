const mongoose = require("mongoose");

// A baggage problem reported by Baggage Handling (SRS FR-3.6). Acts as the "incident".
const baggageIssueSchema = new mongoose.Schema(
  {
    flight: { type: mongoose.Schema.Types.ObjectId, ref: "Flight", required: true },
    luggage: { type: mongoose.Schema.Types.ObjectId, ref: "Luggage", default: null },
    description: { type: String, required: true, trim: true },
    severity: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
    status: { type: String, enum: ["Open", "Investigating", "Resolved"], default: "Open" },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    resolution: { type: String, trim: true, default: "" },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("BaggageIssue", baggageIssueSchema);