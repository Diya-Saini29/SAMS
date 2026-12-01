const Announcement = require("../models/Announcement");

// Sets publishedAt the first time an announcement is published
const applyPublishDate = (doc) => {
  if (doc.status === "Published" && !doc.publishedAt) doc.publishedAt = new Date();
  if (doc.status === "Draft") doc.publishedAt = null;
};

const getAnnouncements = async (req, res) => {
  try {
    const rows = await Announcement.find().populate("author", "name").sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const { title, body, status } = req.body || {};
    const doc = new Announcement({ title, body, status, author: req.user.id });
    applyPublishDate(doc);
    await doc.save();
    res.status(201).json({ success: true, message: "Announcement created", data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const updateAnnouncement = async (req, res) => {
  try {
    const doc = await Announcement.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Announcement not found" });
    const { title, body, status } = req.body || {};
    if (title !== undefined) doc.title = title;
    if (body !== undefined) doc.body = body;
    if (status !== undefined) doc.status = status;
    applyPublishDate(doc);
    await doc.save();
    res.status(200).json({ success: true, message: "Announcement updated", data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    const doc = await Announcement.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Announcement not found" });
    res.status(200).json({ success: true, message: "Announcement deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement };