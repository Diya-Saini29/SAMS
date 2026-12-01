const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { ROLES, normalizeRole } = require("../config/roles");
const toUserResponse = require("../utils/userResponse");

const generateToken = (user) => {
  const { role, department } = normalizeRole(user);
  return jwt.sign(
    {
      id: user._id,
      role,
      department,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    }
  );
};

// Public self-registration — always creates a PASSENGER (SRS FR-1.2).
// Any role/department sent by the client is ignored.
const register = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const existingUser = await User.findOne({ email: String(email).toLowerCase().trim() });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "User with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: ROLES.PASSENGER,
      department: null,
    });

    return res.status(201).json({
      success: true,
      message: "Passenger account created successfully",
      data: {
        token: generateToken(user),
        user: toUserResponse(user),
      },
    });
  } catch (error) {
    // Details go to the server log only, never to the user (SRS NFR-8)
    console.error("Registration failed:", error.message);
    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

// Login existing user
const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.active === false) {
      return res.status(403).json({
        success: false,
        message: "Your account is deactivated. Contact the administrator.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token: generateToken(user),
        user: toUserResponse(user),
      },
    });
  } catch (error) {
    // Details go to the server log only, never to the user (SRS NFR-8)
    console.error("Login failed:", error.message);
    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

module.exports = {
  register,
  login,
};