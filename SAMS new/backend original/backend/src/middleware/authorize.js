const { check } = require("../config/permissions");

// Usage: router.get("/", protect, authorize("flights", "read"), handler)
// Sets req.scope = "all" | "own" for the controller to use.
const authorize = (resource, action) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  const { allowed, scope } = check(req.user, resource, action);

  if (!allowed) {
    return res.status(403).json({
      success: false,
      message: "Access denied. Insufficient permissions.",
    });
  }

  req.scope = scope;
  next();
};

module.exports = authorize;