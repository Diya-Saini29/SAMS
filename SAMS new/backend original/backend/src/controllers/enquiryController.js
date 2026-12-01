/**
 * Service enquiries (SRS Table 2.3: Passenger Services handles "service enquiries").
 * Passengers ask a question; Passenger Services replies; the passenger is notified.
 */
const mongoose = require("mongoose");
const ServiceEnquiry = require("../models/ServiceEnquiry");
const Flight = require("../models/Flight");
const { emitEvent } = require("../services/eventService");
const { recordAudit } = require("../services/auditService");

const populate = (q) =>
  q.populate("passenger", "name email").populate("flight", "flightNumber origin destination departureTime status").populate("repliedBy", "name");

// GET /api/enquiries — passengers: their own; Passenger Services / admin: all
const getEnquiries = async (req, res) => {
  try {
    const filter = req.scope === "own" ? { passenger: req.user.id } : {};
    if (req.query.status) filter.status = req.query.status;
    const rows = await populate(ServiceEnquiry.find(filter).sort({ createdAt: -1 }));
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/enquiries  body: { subject, message, flight? }  (passengers)
const createEnquiry = async (req, res) => {
  try {
    const { subject, message, flight: flightId } = req.body || {};
    let flight = null;
    if (flightId) {
      if (!mongoose.Types.ObjectId.isValid(String(flightId))) {
        return res.status(400).json({ success: false, message: "Invalid flight selected" });
      }
      flight = await Flight.findById(flightId);
      if (!flight) return res.status(400).json({ success: false, message: "Selected flight does not exist" });
    }
    const enquiry = await ServiceEnquiry.create({
      passenger: req.user.id,
      subject: String(subject || "").trim(),
      message: String(message || "").trim(),
      flight: flight ? flight._id : null,
    });
    res.status(201).json({ success: true, message: "Enquiry sent to Passenger Services", data: await populate(ServiceEnquiry.findById(enquiry._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// PATCH /api/enquiries/:id  body: { reply?, status? }  (Passenger Services)
const updateEnquiry = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: "Enquiry not found" });
    }
    const enquiry = await ServiceEnquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ success: false, message: "Enquiry not found" });

    const { reply, status } = req.body || {};
    const before = { status: enquiry.status, reply: enquiry.reply };
    const newReply = reply !== undefined ? String(reply).trim() : enquiry.reply;

    if (status === "Answered" && !newReply) {
      return res.status(400).json({ success: false, message: "Write a reply first" });
    }

    const isNewReply = reply !== undefined && newReply && newReply !== enquiry.reply;
    if (isNewReply) {
      enquiry.reply = newReply;
      enquiry.repliedBy = req.user.id;
      enquiry.repliedAt = new Date();
      enquiry.status = "Answered";
    }
    if (status !== undefined) enquiry.status = status;
    await enquiry.save();

    await recordAudit({
      user: req.user,
      action: isNewReply ? "ENQUIRY_ANSWERED" : "ENQUIRY_UPDATED",
      entityType: "ServiceEnquiry",
      entityId: enquiry._id,
      before,
      after: { status: enquiry.status, reply: enquiry.reply },
    });

    if (isNewReply) {
      // The passenger gets an alert (direct recipient) — not an incident
      await emitEvent({
        eventType: "ENQUIRY_ANSWERED",
        entityType: "ServiceEnquiry",
        entityId: enquiry._id,
        actor: req.user.id,
        department: req.user.department,
        correlationId: `ServiceEnquiry:${enquiry._id}`,
        payload: { subject: enquiry.subject, reply: enquiry.reply.slice(0, 140), passengerId: enquiry.passenger },
      });
    }

    res.status(200).json({ success: true, message: isNewReply ? "Reply sent" : "Enquiry updated", data: await populate(ServiceEnquiry.findById(enquiry._id)) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getEnquiries, createEnquiry, updateEnquiry };