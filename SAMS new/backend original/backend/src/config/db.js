const mongoose = require("mongoose");

// TLS certificates are always checked (SRS NFR-8). Only if your network breaks certificate
// checks (some antivirus / college proxies do), set DB_ALLOW_INVALID_CERTS=true in .env —
// for local development only, never for the final demo or deployment.
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      tls: true,
      tlsAllowInvalidCertificates: process.env.DB_ALLOW_INVALID_CERTS === "true",
    });

    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;