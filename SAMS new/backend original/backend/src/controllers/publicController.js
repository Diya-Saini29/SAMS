const Flight = require("../models/Flight");
const Transportation = require("../models/Transportation");
const Announcement = require("../models/Announcement");

// Allow-listed public fields only (SRS FR-4.5). Nothing personal or internal.
const PUBLIC_FLIGHT_FIELDS = "flightNumber airline origin destination departureTime arrivalTime gate status";
const PUBLIC_TRANSPORT_FIELDS = "vehicleType route scheduledTime status flight"; // no driver / vehicle number

// GET /api/public/flights
const publicFlights = async (req, res) => {
  try {
    const flights = await Flight.find().select(PUBLIC_FLIGHT_FIELDS).sort({ departureTime: 1 });
    res.status(200).json({ success: true, count: flights.length, data: flights });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load flights" });
  }
};

// GET /api/public/transport
const publicTransport = async (req, res) => {
  try {
    const rows = await Transportation.find({ status: { $in: ["Scheduled", "In Transit"] } })
      .select(PUBLIC_TRANSPORT_FIELDS)
      .populate("flight", "flightNumber origin destination")
      .sort({ scheduledTime: 1 });
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load transport" });
  }
};

// GET /api/public/announcements — published only (SRS TC-14)
const publicAnnouncements = async (req, res) => {
  try {
    const rows = await Announcement.find({ status: "Published" })
      .select("title body publishedAt")
      .sort({ publishedAt: -1 });
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load announcements" });
  }
};

module.exports = { publicFlights, publicTransport, publicAnnouncements };