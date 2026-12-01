const mongoose = require("mongoose");

// A sensitive change waiting for (or decided by) an approver (SRS F6, Table 5.1)
const changeRequestSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // key of CHANGE_TYPES, e.g. FLIGHT_CANCEL
    entityType: { type: String, required: true }, // Flight, Transportation, User
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    correlationId: { type: String, index: true }, // links decisions to the incident timeline
    summary: { type: String, required: true }, // e.g. "Cancel AI 203"
    changes: { type: Object, default: {} }, // proposed values (changed fields only)
    current: { type: Object, default: {} }, // values at request time, for review
    baseVersion: { type: String, default: null }, // record's updatedAt when requested (stale check)

    requester: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    requesterName: { type: String, default: "" },
    requesterRole: { type: String, default: null },
    department: { type: String, default: null },

    status: {
      type: String,
      enum: ["Pending", "Applied", "Rejected", "Urgent-applied", "Post-reviewed"],
      default: "Pending",
      index: true,
    },
    dueAt: { type: Date, default: null }, // approval decision due (15 min)

    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewerName: { type: String, default: "" },
    decidedAt: { type: Date, default: null },
    reason: { type: String, default: "" }, // rejection reason (required) or approval note

    urgentReason: { type: String, default: "" }, // FR-6.4
    postReviewedBy: { type: String, default: "" },
    postReviewedAt: { type: Date, default: null },
    postReviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ChangeRequest", changeRequestSchema);