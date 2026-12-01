const AuditLog = require("../models/AuditLog");

// GET /api/audit-logs?action=FLIGHT_UPDATED&entityType=Flight&limit=200
// Read-only for Central / Super Admin (SRS FR-7.3). There is no edit or delete endpoint.
const getAuditLogs = async (req, res) => {
  try {
    const filter = {};
    if (req.query.action) filter.action = String(req.query.action);
    if (req.query.entityType) filter.entityType = String(req.query.entityType);
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const rows = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit);
    res.status(200).json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getAuditLogs };