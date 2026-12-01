const express = require("express");
const { getEnquiries, createEnquiry, updateEnquiry } = require("../controllers/enquiryController");
const protect = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const validateId = require("../middleware/validateId");

const router = express.Router();

// A badly formed :id answers 404 "Enquiry not found" instead of a raw database error
router.param("id", validateId("Enquiry"));

router.get("/", protect, authorize("enquiries", "read"), getEnquiries);
router.post("/", protect, authorize("enquiries", "create"), createEnquiry);
router.patch("/:id", protect, authorize("enquiries", "update"), updateEnquiry);

module.exports = router;