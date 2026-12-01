const express = require("express");
const { register, login } = require("../controllers/authController");
const protect = require("../middleware/authMiddleware");
const User = require("../models/User");
const toUserResponse = require("../utils/userResponse");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);

// Current user's profile + permissions (protect already checked active state)
router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists",
      });
    }

    res.status(200).json({
      success: true,
      user: toUserResponse(user),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Could not load profile",
    });
  }
});

module.exports = router;