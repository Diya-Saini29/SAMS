const express = require("express");
const { publicFlights, publicTransport, publicAnnouncements } = require("../controllers/publicController");

const router = express.Router();

// No login needed (SRS FR-4.1)
router.get("/flights", publicFlights);
router.get("/transport", publicTransport);
router.get("/announcements", publicAnnouncements);

module.exports = router;