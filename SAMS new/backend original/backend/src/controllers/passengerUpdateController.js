/**
 * Passenger updates (SRS Table 2.3 / 3.4: Passenger Services communicates updates and sees
 * journey summaries). Passenger identities are never returned — only counts.
 */
const mongoose = require("mongoose");
const Flight = require("../models/Flight");
const PassengerJourney = require("../models/PassengerJourney");
const OperationalEvent = require("../models/OperationalEvent");
const Notification = require("../models/Notification");
const { emitEvent } = require("../services/eventService");
const { recordAudit } = require("../services/auditService");

// GET /api/passenger-updates/flights — flights with how many passengers are travelling on them
const getFlightSummaries = async (req, res) => {
  try {
    const [flights, journeys] = await Promise.all([
      Flight.find().select("flightNumber airline origin destination departureTime gate status").sort({ departureTime: 1 }),
      PassengerJourney.find({ status: "Active" }).select("segments"),
    ]);
    const count = new Map();
    journeys.forEach((j) => (j.segments || []).forEach((s) => count.set(String(s.flight), (count.get(String(s.flight)) || 0) + 1)));
    const data = flights.map((f) => ({ ...f.toObject(), passengers: count.get(String(f._id)) || 0 }));
    res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/passenger-updates — updates already sent, with delivery / seen counts
const getUpdates = async (req, res) => {
  try {
    const events = await OperationalEvent.find({ eventType: "PASSENGER_UPDATE" }).populate("actor", "name").sort({ createdAt: -1 }).limit(200);
    const notes = await Notification.find({ event: { $in: events.map((e) => e._id) } }).select("event acknowledgedAt");
    const data = events.map((e) => {
      const mine = notes.filter((n) => String(n.event) === String(e._id));
      return {
        _id: e._id,
        flightNumber: e.payload?.flightNumber,
        title: e.payload?.title,
        message: e.payload?.message,
        sentBy: e.actor?.name || "—",
        sentAt: e.createdAt,
        recipients: mine.length,
        seen: mine.filter((n) => n.acknowledgedAt).length,
        correlationId: e.correlationId,
      };
    });
    res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/passenger-updates  body: { flight, title, message }
const sendUpdate = async (req, res) => {
  try {
    const { flight: flightId, title, message } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(String(flightId || ""))) {
      return res.status(400).json({ success: false, message: "A valid flight must be selected" });
    }
    const t = String(title || "").trim().slice(0, 120);
    const m = String(message || "").trim().slice(0, 500);
    if (!t || !m) return res.status(400).json({ success: false, message: "Title and message are required" });

    const flight = await Flight.findById(flightId);
    if (!flight) return res.status(400).json({ success: false, message: "Selected flight does not exist" });

    const event = await emitEvent({
      eventType: "PASSENGER_UPDATE",
      entityType: "Flight",
      entityId: flight._id,
      actor: req.user.id,
      department: req.user.department,
      correlationId: `Flight:${flight._id}`,
      payload: { flightId: flight._id, flightNumber: flight.flightNumber, title: t, message: m },
    });
    if (!event) return res.status(500).json({ success: false, message: "Update could not be sent" });

    const recipients = await Notification.countDocuments({ event: event._id });
    await recordAudit({
      user: req.user,
      action: "PASSENGER_UPDATE_SENT",
      entityType: "Flight",
      entityId: flight._id,
      after: { flight: flight.flightNumber, title: t, recipients },
    });

    res.status(201).json({
      success: true,
      message: recipients ? `Update sent to ${recipients} passenger${recipients > 1 ? "s" : ""}` : "Saved — no passengers have a journey on this flight yet",
      data: { recipients },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getFlightSummaries, getUpdates, sendUpdate };