const mongoose = require("mongoose");

// A passenger's question to Passenger Services (SRS Table 2.3 "service enquiries")
const serviceEnquirySchema = new mongoose.Schema(
  {
    passenger: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    flight: { type: mongoose.Schema.Types.ObjectId, ref: "Flight", default: null },
    status: { type: String, enum: ["Open", "Answered", "Closed"], default: "Open" },
    reply: { type: String, trim: true, default: "" },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    repliedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ServiceEnquiry", serviceEnquirySchema);