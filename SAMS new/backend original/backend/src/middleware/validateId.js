const mongoose = require("mongoose");

/**
 * Checks the :id in the URL before the controller runs (SRS NFR error handling).
 *
 * MongoDB ids are 24-character hex strings. If the URL has something else,
 * e.g. /api/flights/abc, Mongoose throws "Cast to ObjectId failed ..." and the
 * user sees that raw database error. A wrong id simply means the record does not
 * exist, so we answer a clean 404 "<label> not found" instead.
 *
 * Usage in a routes file (runs for every route with :id in it):
 *   router.param("id", validateId("Flight"));
 */
const validateId = (label = "Record") => (req, res, next, id) => {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    return res.status(404).json({ success: false, message: `${label} not found` });
  }
  next();
};

module.exports = validateId;