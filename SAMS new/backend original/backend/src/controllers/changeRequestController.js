/**
 * Approval workflow endpoints (SRS F6).
 *   GET  /api/change-requests?status=pending
 *   POST /api/change-requests/:id/approve   { note? }
 *   POST /api/change-requests/:id/reject    { reason }   (reason required, FR-6.3)
 *   POST /api/change-requests/:id/review    { note? }    (post-review of urgent changes, FR-6.4)
 * Requests are created by the normal update/delete endpoints when a change is sensitive.
 */
const mongoose = require("mongoose");
const ChangeRequest = require("../models/ChangeRequest");
const Flight = require("../models/Flight");
const Transportation = require("../models/Transportation");
const User = require("../models/User");
const { canApproveType, CHANGE_TYPES } = require("../config/approvals");
const { DEPARTMENT_ROLES } = require("../config/roles");
const { recordAudit } = require("../services/auditService");
const { emitEvent } = require("../services/eventService");
const { versionOf } = require("../services/changeRequestService");
const { applyFlightUpdate, applyFlightDelete, applyTransportDelete, applyUserRoleChange } = require("../services/applyChanges");

const isAdmin = (u) => ["central_admin", "super_admin"].includes(u.role);
const isOwn = (cr, user) => String(cr.requester) === String(user.id);

// Who sees which requests: admins all; department users their department's + ones they may decide
const visibleTo = (cr, user) => {
  if (isAdmin(user)) return true;
  if (DEPARTMENT_ROLES.includes(user.role)) {
    return cr.department === user.department || isOwn(cr, user) || canApproveType(user, cr.type);
  }
  return false;
};

const withFlags = (cr, user) => ({
  ...cr.toObject(),
  typeLabel: CHANGE_TYPES[cr.type]?.label || cr.type,
  canDecide: cr.status === "Pending" && canApproveType(user, cr.type) && !isOwn(cr, user),
  canReview: cr.status === "Urgent-applied" && isAdmin(user) && !isOwn(cr, user),
  isMine: isOwn(cr, user),
});

// GET /api/change-requests?status=pending
const getChangeRequests = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status === "pending") filter.status = { $in: ["Pending", "Urgent-applied"] };
    const rows = await ChangeRequest.find(filter).sort({ createdAt: -1 }).limit(300);
    const data = rows.filter((cr) => visibleTo(cr, req.user)).map((cr) => withFlags(cr, req.user));
    res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const load = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
    res.status(404).json({ success: false, message: "Change request not found" });
    return null;
  }
  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr || !visibleTo(cr, req.user)) {
    res.status(404).json({ success: false, message: "Change request not found" });
    return null;
  }
  return cr;
};

// Common checks for approve / reject. Returns an error [status, message] or null.
const decisionError = (cr, user) => {
  if (isOwn(cr, user)) return [403, "You cannot approve or reject your own request"]; // FR-6.5, TC-10
  if (!canApproveType(user, cr.type)) return [403, "You are not allowed to decide this request"];
  if (cr.status !== "Pending") return [409, `This request is already ${cr.status}`];
  return null;
};

// The record must not have changed since the request was made (stale check)
const currentVersion = async (cr) => {
  const Model = { Flight, Transportation, User }[cr.entityType];
  const doc = Model ? await Model.findById(cr.entityId) : null;
  return { exists: Boolean(doc), version: versionOf(doc) };
};

// Requester as the actor of the applied change (the reviewer is recorded on the decision)
const requesterAsUser = (cr) => ({ id: cr.requester, name: cr.requesterName, role: cr.requesterRole, department: cr.department });

const apply = (cr, note) => {
  const user = requesterAsUser(cr);
  switch (cr.type) {
    case "FLIGHT_CANCEL":
    case "FLIGHT_RESCHEDULE":
      return applyFlightUpdate({ flightId: cr.entityId, updates: cr.changes, user, note });
    case "FLIGHT_DELETE":
      return applyFlightDelete({ flightId: cr.entityId, user, note });
    case "TRANSPORT_DELETE":
      return applyTransportDelete({ transportId: cr.entityId, user, note });
    case "USER_ROLE_CHANGE":
      return applyUserRoleChange({ userId: cr.entityId, role: cr.changes.role, department: cr.changes.department, user, note });
    default:
      return { ok: false, status: 400, message: "Unknown change type" };
  }
};

const announce = (eventType, cr, user, extra = {}) =>
  emitEvent({
    eventType,
    entityType: "ChangeRequest",
    entityId: cr._id,
    actor: user.id,
    department: user.department,
    correlationId: cr.correlationId,
    payload: { summary: cr.summary, reviewerName: user.name, recipients: [`user:${cr.requester}`], ...extra },
  });

// POST /api/change-requests/:id/approve
const approve = async (req, res) => {
  try {
    const cr = await load(req, res);
    if (!cr) return;
    const err = decisionError(cr, req.user);
    if (err) return res.status(err[0]).json({ success: false, message: err[1] });

    const { exists, version } = await currentVersion(cr);
    if (!exists) return res.status(409).json({ success: false, message: "The record no longer exists — reject this request" });
    if (cr.baseVersion && version !== cr.baseVersion) {
      return res.status(409).json({ success: false, message: "The record changed after this request was made — reject it and ask for a new request" });
    }

    // Claim the request first so two reviewers can't apply it twice
    const note = String(req.body?.note || "").trim();
    const decision = { reviewer: req.user.id, reviewerName: req.user.name, decidedAt: new Date(), reason: note };
    const claimed = await ChangeRequest.updateOne({ _id: cr._id, status: "Pending" }, { $set: { status: "Applied", ...decision } });
    if (!claimed.matchedCount) return res.status(409).json({ success: false, message: "This request was already decided" });

    // Same validation, audit and events as a direct update (FR-6.6)
    const result = await apply(cr, `Approved by ${req.user.name}${note ? ` — ${note}` : ""}`);
    if (!result.ok) {
      await ChangeRequest.updateOne({ _id: cr._id }, { $set: { status: "Pending", reviewer: null, reviewerName: "", decidedAt: null, reason: "" } });
      return res.status(result.status).json({ success: false, message: result.message });
    }

    await recordAudit({ user: req.user, action: "CHANGE_APPROVED", entityType: cr.entityType, entityId: cr.entityId, correlationId: cr.correlationId, note: cr.summary });
    await announce("CHANGE_APPROVED", cr, req.user);

    const fresh = await ChangeRequest.findById(cr._id);
    res.status(200).json({ success: true, message: `Approved and applied: ${cr.summary}`, data: withFlags(fresh, req.user) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// POST /api/change-requests/:id/reject  { reason }
const reject = async (req, res) => {
  try {
    const cr = await load(req, res);
    if (!cr) return;
    const err = decisionError(cr, req.user);
    if (err) return res.status(err[0]).json({ success: false, message: err[1] });

    const reason = String(req.body?.reason || "").trim();
    if (!reason) return res.status(400).json({ success: false, message: "A reason is required to reject" });

    const claimed = await ChangeRequest.updateOne(
      { _id: cr._id, status: "Pending" },
      { $set: { status: "Rejected", reviewer: req.user.id, reviewerName: req.user.name, decidedAt: new Date(), reason } }
    );
    if (!claimed.matchedCount) return res.status(409).json({ success: false, message: "This request was already decided" });

    await recordAudit({ user: req.user, action: "CHANGE_REJECTED", entityType: cr.entityType, entityId: cr.entityId, correlationId: cr.correlationId, note: `${cr.summary} — ${reason}` });
    await announce("CHANGE_REJECTED", cr, req.user, { reason });

    const fresh = await ChangeRequest.findById(cr._id);
    res.status(200).json({ success: true, message: `Rejected: ${cr.summary}`, data: withFlags(fresh, req.user) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// POST /api/change-requests/:id/review  { note? } — Central Admin reviews an urgent change afterwards
const review = async (req, res) => {
  try {
    const cr = await load(req, res);
    if (!cr) return;
    if (!isAdmin(req.user)) return res.status(403).json({ success: false, message: "Only Central Administration reviews urgent changes" });
    if (isOwn(cr, req.user)) return res.status(403).json({ success: false, message: "You cannot review your own change" });
    if (cr.status !== "Urgent-applied") return res.status(409).json({ success: false, message: "Only urgent changes need a review" });

    const note = String(req.body?.note || "").trim();
    await ChangeRequest.updateOne(
      { _id: cr._id, status: "Urgent-applied" },
      { $set: { status: "Post-reviewed", postReviewedBy: req.user.name, postReviewedAt: new Date(), postReviewNote: note } }
    );
    await recordAudit({ user: req.user, action: "CHANGE_POST_REVIEWED", entityType: cr.entityType, entityId: cr.entityId, correlationId: cr.correlationId, note: `${cr.summary}${note ? ` — ${note}` : ""}` });
    await announce("CHANGE_POST_REVIEWED", cr, req.user, { note });

    const fresh = await ChangeRequest.findById(cr._id);
    res.status(200).json({ success: true, message: "Review recorded", data: withFlags(fresh, req.user) });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { getChangeRequests, approve, reject, review };