const express = require("express");
const { getUsers, createUser, updateUser } = require("../controllers/userController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "User not found" instead of a raw database error
router.param("id", validateId("User"));

router.get("/", protect, authorize("users", "read"), getUsers);
router.post("/", protect, authorize("users", "create"), createUser);
router.patch("/:id", protect, authorize("users", "update"), updateUser);
router.put("/:id", protect, authorize("users", "update"), updateUser);

module.exports = router;