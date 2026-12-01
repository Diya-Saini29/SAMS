const express = require("express");
const { getActionItems, getTeam, updateActionItem } = require("../controllers/actionItemController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");

const router = express.Router();

router.get("/", protect, authorize("actionItems", "read"), getActionItems);
router.get("/team", protect, authorize("actionItems", "update"), getTeam);
router.patch("/:id", protect, authorize("actionItems", "update"), updateActionItem);

module.exports = router;