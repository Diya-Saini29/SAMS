const mongoose = require("mongoose");

// Equipment / facility problem reported by Maintenance (SRS Table 2.3, FR-3.8).
// If it affects a gate, Flight Operations and Ground Transport are alerted (SRS Table 3.8).
const maintenanceIssueSchema = new mongoose.Schema(
  {
    equipment: { type: String, required: true, trim: true }, // e.g. "Jet bridge", "Baggage belt 4"
    location: { type: String, required: true, trim: true }, // e.g. "Terminal 3, pier B"
    gate: { type: String, default: null, trim: true }, // set when a gate can't be used
    flight: { type: mongoose.Schema.Types.ObjectId, ref: "Flight", default: null },
    description: { type: String, required: true, trim: true },
    severity: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
    status: { type: String, enum: ["Open", "In Repair", "Resolved"], default: "Open" },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    resolution: { type: String, trim: true, default: "" },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MaintenanceIssue", maintenanceIssueSchema);