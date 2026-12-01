const express = require("express");
const { getChangeRequests, approve, reject, review } = require("../controllers/changeRequestController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

// Who may decide is checked per request type in the controller (config/approvals.js)
router.get("/", protect, authorize("changeRequests", "read"), getChangeRequests);
router.post("/:id/approve", protect, authorize("changeRequests", "read"), approve);
router.post("/:id/reject", protect, authorize("changeRequests", "read"), reject);
router.post("/:id/review", protect, authorize("changeRequests", "read"), review);

module.exports = router;