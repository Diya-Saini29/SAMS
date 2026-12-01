const mongoose = require("mongoose");

const luggageSchema = new mongoose.Schema(
  {
    luggageTag: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    passengerName: {
      type: String,
      required: true,
      trim: true,
    },

    flight: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Flight",
      required: true,
    },

    // Optional link to the passenger's account (SRS 5.1) — used so a
    // passenger can see only their own bags
    passenger: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    weight: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: [
        "checked-in",
        "in-transit",
        "arrived",
        "claimed",
        "lost",
      ],
      default: "checked-in",
    },

    location: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Luggage", luggageSchema);