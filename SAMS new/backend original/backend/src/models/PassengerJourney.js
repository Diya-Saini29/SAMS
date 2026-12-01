const mongoose = require("mongoose");

// A passenger's registered trip: one or more flight segments in order (SRS FR-4.2)
const segmentSchema = new mongoose.Schema(
  {
    flight: { type: mongoose.Schema.Types.ObjectId, ref: "Flight", required: true },
    order: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const passengerJourneySchema = new mongoose.Schema(
  {
    passenger: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, trim: true, default: "" },
    segments: {
      type: [segmentSchema],
      validate: [(v) => v.length >= 1 && v.length <= 4, "A journey needs 1 to 4 flights"],
    },
    status: { type: String, enum: ["Active", "Completed", "Cancelled"], default: "Active" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("PassengerJourney", passengerJourneySchema);