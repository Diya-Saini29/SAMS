const mongoose = require("mongoose");
const { ROLE_VALUES, LEGACY_ROLE_MAP } = require("../config/roles");
const { DEPARTMENT_CODES } = require("../config/departments");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      required: true,
      // New roles + old prototype roles (old ones are mapped automatically
      // and converted by `npm run migrate:roles`)
      enum: [...ROLE_VALUES, ...Object.keys(LEGACY_ROLE_MAP)],
    },

    // Only for department_staff / department_supervisor
    department: {
      type: String,
      enum: [...DEPARTMENT_CODES, null],
      default: null,
    },

    // Inactive users cannot log in or use the API
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);