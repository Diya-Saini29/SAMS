/**
 * Keeps only the allowed fields from a request body (SRS FR-2.1, NFR-8).
 *
 * Why: Mongoose treats keys like "$set" or "$unset" in an update as database
 * operators. If we pass req.body straight to the database, a client can hide a
 * change inside { "$set": { status: "Cancelled" } } and skip our checks (for
 * example the approval check for cancelling a flight). It could also set
 * fields it should never control, such as _id or createdAt.
 *
 * pickFields({ gate: "B2", $set: {...}, _id: "x" }, ["gate", "status"])
 *   -> { gate: "B2" }
 */
const pickFields = (body, allowed) => {
  const source = body && typeof body === "object" ? body : {};
  const picked = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key)) picked[key] = source[key];
  }
  return picked;
};

module.exports = pickFields;