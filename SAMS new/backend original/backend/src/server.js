const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

// Routes
const authRoutes = require("./routes/authRoutes");
const flightRoutes = require("./routes/flightRoutes");
const luggageRoutes = require("./routes/luggageRoutes");
const visitorRoutes = require("./routes/visitorRoutes");
const staffRoutes = require("./routes/staffRoutes");
const transportationRoutes = require("./routes/transportationRoutes");
const userRoutes = require("./routes/userRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const publicRoutes = require("./routes/publicRoutes");
const journeyRoutes = require("./routes/journeyRoutes");
const announcementRoutes = require("./routes/announcementRoutes");
const baggageIssueRoutes = require("./routes/baggageIssueRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const actionItemRoutes = require("./routes/actionItemRoutes");
const incidentRoutes = require("./routes/incidentRoutes");
const auditLogRoutes = require("./routes/auditLogRoutes");
const changeRequestRoutes = require("./routes/changeRequestRoutes");
const overviewRoutes = require("./routes/overviewRoutes");
const maintenanceIssueRoutes = require("./routes/maintenanceIssueRoutes");
const enquiryRoutes = require("./routes/enquiryRoutes");
const passengerUpdateRoutes = require("./routes/passengerUpdateRoutes");
const { reprocessPending } = require("./services/eventService");
const { checkOverdueTasks } = require("./services/escalationService");
const { ESCALATION_CHECK_SECONDS } = require("./config/escalationRules");

const app = express();

// Middleware
// CORS: only the frontend origin(s) in CLIENT_ORIGIN may call the API (SRS NFR-11).
// If CLIENT_ORIGIN is not set, every origin is allowed (local development only).
const allowedOrigins = (process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true }));
app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);

// Operational routes
app.use("/api/flights", flightRoutes);
app.use("/api/luggage", luggageRoutes);
app.use("/api/visitors", visitorRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/transportation", transportationRoutes);

// Administration
app.use("/api/admin/users", userRoutes);
app.use("/api/admin/overview", overviewRoutes);
app.use("/api/departments", departmentRoutes);

// Public portal (no login) + passenger + announcements
app.use("/api/public", publicRoutes);
app.use("/api/passenger/journeys", journeyRoutes);
app.use("/api/announcements", announcementRoutes);

// Coordination: baggage issues, notifications, action items
app.use("/api/baggage-issues", baggageIssueRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/action-items", actionItemRoutes);

// Incident timeline + audit trail
app.use("/api/incidents", incidentRoutes);
app.use("/api/audit-logs", auditLogRoutes);

// Approvals for sensitive changes
app.use("/api/change-requests", changeRequestRoutes);

// Phase 8 — Maintenance + Passenger Services
app.use("/api/maintenance-issues", maintenanceIssueRoutes);
app.use("/api/enquiries", enquiryRoutes);
app.use("/api/passenger-updates", passengerUpdateRoutes);

// Test route
app.get("/", (req, res) => {
    res.json({
        message: "Smart Airport System API is running"
    });
});

// Unknown API address -> JSON 404 (instead of Express's HTML "Cannot GET ..." page)
app.use("/api", (req, res) => {
    res.status(404).json({ success: false, message: "API route not found" });
});

// Last-resort error handler (SRS NFR error handling, NFR-8).
// Without it, Express sends an HTML page with the full error trace, which shows
// server folder paths and library names to whoever sent the request.
// The details are logged on the server; the user only gets a short message.
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ success: false, message: "Request body is not valid JSON" });
    }
    if (err.type === "entity.too.large") {
        return res.status(413).json({ success: false, message: "Request body is too large" });
    }
    console.error("Unhandled error:", err);
    res.status(err.status || 500).json({ success: false, message: "Something went wrong on the server" });
});

// Server port
const PORT = process.env.PORT || 5000;

// Start server only after MongoDB connects
const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

        // Recovery job: retry events whose processing failed (SRS FR-5.7)
        reprocessPending().catch((e) => console.error("Recovery failed:", e.message));
        setInterval(() => reprocessPending().catch(() => {}), 60 * 1000);

        // Overdue-task escalation check (SRS FR-8.5, default every 60 s)
        checkOverdueTasks().catch((e) => console.error("Escalation check failed:", e.message));
        setInterval(() => checkOverdueTasks().catch((e) => console.error("Escalation check failed:", e.message)), ESCALATION_CHECK_SECONDS * 1000);
    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
};

startServer();