const mongoose = require("mongoose");
const PassengerJourney = require("../models/PassengerJourney");
const Flight = require("../models/Flight");
const { journeyStatus } = require("../utils/journeyStatus");

const FLIGHT_FIELDS = "flightNumber airline origin destination departureTime arrivalTime gate status";

// Adds state + alerts to a journey for the response
const withStatus = (journey) => {
  const j = journey.toObject ? journey.toObject() : journey;
  j.segments = [...(j.segments || [])].sort((a, b) => a.order - b.order);
  return { ...j, ...journeyStatus(j.segments) };
};

const loadJourney = (id) => PassengerJourney.findById(id).populate("segments.flight", FLIGHT_FIELDS);

// Checks the flights exist and form a real trip. Returns { segments } or { error }.
const buildSegments = async (flightIds) => {
  if (!Array.isArray(flightIds) || flightIds.length < 1 || flightIds.length > 4) {
    return { error: "Choose 1 to 4 flights" };
  }
  if (flightIds.some((id) => !mongoose.Types.ObjectId.isValid(String(id)))) {
    return { error: "Invalid flight selected" };
  }
  if (new Set(flightIds.map(String)).size !== flightIds.length) {
    return { error: "The same flight is selected twice" };
  }

  const found = await Flight.find({ _id: { $in: flightIds } });
  const byId = Object.fromEntries(found.map((f) => [String(f._id), f]));
  const flights = flightIds.map((id) => byId[String(id)]);
  if (flights.some((f) => !f)) return { error: "Selected flight does not exist" };

  for (let i = 1; i < flights.length; i += 1) {
    const prev = flights[i - 1];
    const cur = flights[i];
    if (prev.destination !== cur.origin) {
      return { error: `Flight ${i + 1} (${cur.flightNumber}) must depart from ${prev.destination}` };
    }
    if (new Date(cur.departureTime) <= new Date(prev.departureTime)) {
      return { error: `${cur.flightNumber} must depart after ${prev.flightNumber}` };
    }
  }

  return { segments: flightIds.map((flight, i) => ({ flight, order: i + 1 })) };
};

// GET /api/passenger/journeys — own journeys only (admins with read see all)
const getJourneys = async (req, res) => {
  try {
    const filter = req.scope === "own" ? { passenger: req.user.id } : {};
    const journeys = await PassengerJourney.find(filter)
      .populate("segments.flight", FLIGHT_FIELDS)
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: journeys.length, data: journeys.map(withStatus) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/passenger/journeys  body: { title, flights: [flightId, ...] }
const createJourney = async (req, res) => {
  try {
    const { title, flights } = req.body || {};
    const built = await buildSegments(flights);
    if (built.error) return res.status(400).json({ success: false, message: built.error });

    const journey = await PassengerJourney.create({
      passenger: req.user.id, // always the signed-in passenger — never taken from the body
      title: title || "",
      segments: built.segments,
    });

    res.status(201).json({
      success: true,
      message: "Journey registered",
      data: withStatus(await loadJourney(journey._id)),
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// Owner check shared by update/delete (404 so others' journeys stay invisible)
const findOwn = async (req) => {
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) return null;
  const journey = await PassengerJourney.findById(req.params.id);
  if (!journey) return null;
  if (req.scope === "own" && String(journey.passenger) !== String(req.user.id)) return null;
  return journey;
};

// PATCH /api/passenger/journeys/:id  body: { title?, flights?, status? }
const updateJourney = async (req, res) => {
  try {
    const journey = await findOwn(req);
    if (!journey) return res.status(404).json({ success: false, message: "Journey not found" });

    const { title, flights, status } = req.body || {};
    if (flights !== undefined) {
      const built = await buildSegments(flights);
      if (built.error) return res.status(400).json({ success: false, message: built.error });
      journey.segments = built.segments;
    }
    if (title !== undefined) journey.title = title;
    if (status !== undefined) journey.status = status;

    await journey.save();
    res.status(200).json({ success: true, message: "Journey updated", data: withStatus(await loadJourney(journey._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// DELETE /api/passenger/journeys/:id
const deleteJourney = async (req, res) => {
  try {
    const journey = await findOwn(req);
    if (!journey) return res.status(404).json({ success: false, message: "Journey not found" });
    await PassengerJourney.deleteOne({ _id: journey._id });
    res.status(200).json({ success: true, message: "Journey removed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getJourneys, createJourney, updateJourney, deleteJourney, buildSegments };