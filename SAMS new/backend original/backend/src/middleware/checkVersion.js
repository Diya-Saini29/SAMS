const mongoose = require("mongoose");

/**
 * Optimistic concurrency check (SRS NFR-5, TC-15).
 * The edit form sends back the record's `updatedAt` as it was when the user opened it.
 * If someone else saved the record since then, the save is refused with 409 and the
 * newer data is kept. Requests without `updatedAt` (old clients, scripts) still work.
 *
 * Usage: router.put("/:id", protect, authorize(...), checkVersion(Flight, "flight"), updateFlight)
 */
const checkVersion = (Model, label = "record") => async (req, res, next) => {
  try {
    const seen = req.body?.updatedAt;
    if (req.body) delete req.body.updatedAt; // never let the client set timestamps
    if (!seen || !mongoose.Types.ObjectId.isValid(String(req.params.id))) return next();

    const current = await Model.findById(req.params.id);
    if (!current) return next(); // the controller answers 404

    if (new Date(current.updatedAt).getTime() !== new Date(seen).getTime()) {
      return res.status(409).json({
        success: false,
        conflict: true,
        message: `This ${label} was changed by someone else after you opened it. Your changes were NOT saved — reload and try again.`,
        data: current,
      });
    }
    next();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = checkVersion;