const mongoose = require("mongoose");
const Flight = require("../models/Flight");

// Business rule (SRS 4.5): every luggage / transport record must reference an EXISTING flight.
// Runs before create/update. If the request doesn't include `flight`, it does nothing.
const validateFlightRef = async (req, res, next) => {
  const flightId = req.body?.flight;

  if (flightId === undefined) return next();

  if (!flightId || !mongoose.Types.ObjectId.isValid(String(flightId))) {
    return res.status(400).json({ success: false, message: "A valid flight must be selected" });
  }

  try {
    const exists = await Flight.exists({ _id: flightId });
    if (!exists) {
      return res.status(400).json({ success: false, message: "Selected flight does not exist" });
    }
    next();
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not verify flight" });
  }
};

module.exports = validateFlightRef;