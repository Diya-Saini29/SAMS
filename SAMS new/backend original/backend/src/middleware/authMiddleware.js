const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { normalizeRole } = require("../config/roles");

// Verifies the JWT, then reloads the user from the database so that
// role/department changes and deactivation take effect immediately (SRS FR-1.6, FR-1.7).
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }

  try {
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({ success: false, message: "User no longer exists" });
    }

    if (user.active === false) {
      return res.status(401).json({ success: false, message: "Account is deactivated" });
    }

    const { role, department } = normalizeRole(user);

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role,
      department,
    };

    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: "Authentication failed" });
  }
};

module.exports = protect;