const mongoose = require("mongoose");

// Public announcements (SRS 5.1). Only "Published" ones are shown on the public portal.
const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    status: { type: String, enum: ["Draft", "Published"], default: "Draft" },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Announcement", announcementSchema);