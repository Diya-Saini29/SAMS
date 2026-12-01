/**
 * SAMS demo data seeder
 *
 *   npm run seed           -> adds demo records that don't exist yet (safe, never deletes)
 *   npm run seed:reset     -> DELETES all SAMS collections, then adds demo records
 *
 * All demo users share the password in DEMO_PASSWORD below.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("./config/db");

const User = require("./models/User");
const Flight = require("./models/Flight");
const Luggage = require("./models/Luggage");
const Visitor = require("./models/Visitor");
const Staff = require("./models/Staff");
const Transportation = require("./models/Transportation");
const Department = require("./models/Department");
const { DEPARTMENTS } = require("./config/departments");
const Announcement = require("./models/Announcement");
const PassengerJourney = require("./models/PassengerJourney");
const ImpactRule = require("./models/ImpactRule");
const BaggageIssue = require("./models/BaggageIssue");
const OperationalEvent = require("./models/OperationalEvent");
const Notification = require("./models/Notification");
const ActionItem = require("./models/ActionItem");
const AuditLog = require("./models/AuditLog");
const ChangeRequest = require("./models/ChangeRequest");
const MaintenanceIssue = require("./models/MaintenanceIssue");
const ServiceEnquiry = require("./models/ServiceEnquiry");
const { DEFAULT_IMPACT_RULES } = require("./config/impactRules");
const { emitEvent } = require("./services/eventService");
const { recordAudit } = require("./services/auditService");
const { flightChange, createChangeRequest } = require("./services/changeRequestService");

const DEMO_PASSWORD = "Sams@123";
const RESET = process.argv.includes("--reset");

// Times are relative to "today" so the dashboard always has current data
const at = (dayOffset, hh, mm = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hh, mm, 0, 0);
  return d;
};

const users = [
  { name: "Admin User", email: "admin@sams.com", role: "central_admin", department: null },
  { name: "Super Admin", email: "superadmin@sams.com", role: "super_admin", department: null },
  { name: "Riya Flight Ops", email: "flightops@sams.com", role: "department_staff", department: "FLIGHT_OPS" },
  { name: "Vikram Flight Ops Supervisor", email: "flightops.supervisor@sams.com", role: "department_supervisor", department: "FLIGHT_OPS" },
  { name: "Arjun Baggage", email: "baggage@sams.com", role: "department_staff", department: "BAGGAGE" },
  { name: "Meera Baggage Supervisor", email: "baggage.supervisor@sams.com", role: "department_supervisor", department: "BAGGAGE" },
  { name: "Kabir Transport", email: "transport@sams.com", role: "department_staff", department: "GROUND_TRANSPORT" },
  { name: "Sana Transport Supervisor", email: "transport.supervisor@sams.com", role: "department_supervisor", department: "GROUND_TRANSPORT" },
  { name: "Rohit Maintenance", email: "maintenance@sams.com", role: "department_staff", department: "MAINTENANCE" },
  { name: "Farhan Maintenance Supervisor", email: "maintenance.supervisor@sams.com", role: "department_supervisor", department: "MAINTENANCE" },
  { name: "Pooja Passenger Services", email: "passenger.services@sams.com", role: "department_staff", department: "PASSENGER_SERVICES" },
  { name: "Anjali Passenger Services Supervisor", email: "passenger.services.supervisor@sams.com", role: "department_supervisor", department: "PASSENGER_SERVICES" },
  { name: "Neha Passenger", email: "passenger@sams.com", role: "passenger", department: null },
];

const flights = [
  { flightNumber: "AI 203", airline: "Air India", origin: "DEL", destination: "BOM", gate: "A3", status: "Boarding", departureTime: at(0, 14, 30), arrivalTime: at(0, 16, 50) },
  { flightNumber: "6E 517", airline: "IndiGo", origin: "BLR", destination: "DEL", gate: "B1", status: "Scheduled", departureTime: at(0, 15, 10), arrivalTime: at(0, 17, 25) },
  { flightNumber: "SG 372", airline: "SpiceJet", origin: "CCU", destination: "BLR", gate: "C4", status: "Delayed", departureTime: at(0, 16, 20), arrivalTime: at(0, 19, 10) },
  { flightNumber: "EK 541", airline: "Emirates", origin: "DXB", destination: "DEL", gate: "A1", status: "Scheduled", departureTime: at(0, 17, 5), arrivalTime: at(0, 18, 45) },
  { flightNumber: "AI 679", airline: "Air India", origin: "BOM", destination: "BLR", gate: "B6", status: "Scheduled", departureTime: at(0, 19, 0), arrivalTime: at(0, 20, 45) },
  { flightNumber: "6E 2041", airline: "IndiGo", origin: "DEL", destination: "CCU", gate: "C2", status: "Scheduled", departureTime: at(1, 8, 15), arrivalTime: at(1, 10, 25) },
];

// flightNumber is resolved to the flight's _id when inserting
const luggage = [
  { luggageTag: "TAG100001", passengerName: "Neha Sharma", flightNumber: "AI 203", weight: 18.5, status: "checked-in", location: "DEL - T3 Belt 4" },
  { luggageTag: "TAG100002", passengerName: "Rahul Verma", flightNumber: "AI 203", weight: 22, status: "in-transit", location: "DEL - Loading Bay" },
  { luggageTag: "TAG100003", passengerName: "Anita Rao", flightNumber: "AI 203", weight: 15.2, status: "lost", location: null },
  { luggageTag: "TAG100004", passengerName: "Vikram Singh", flightNumber: "6E 517", weight: 20.1, status: "checked-in", location: "BLR - T1" },
  { luggageTag: "TAG100005", passengerName: "Priya Nair", flightNumber: "SG 372", weight: 24.7, status: "in-transit", location: "CCU - Sorting" },
  { luggageTag: "TAG100006", passengerName: "Omar Khan", flightNumber: "EK 541", weight: 23, status: "arrived", location: "DEL - Belt 7" },
  { luggageTag: "TAG100007", passengerName: "Sara Joseph", flightNumber: "EK 541", weight: 19.4, status: "claimed", location: "DEL - Belt 7" },
];

const staff = [
  { employeeId: "EMP101", name: "Arjun Mehta", department: "Baggage Handling", role: "Handler", contactNumber: "9876500101", shift: "Morning", status: "Active" },
  { employeeId: "EMP102", name: "Riya Kapoor", department: "Flight Operations", role: "Controller", contactNumber: "9876500102", shift: "Morning", status: "Active" },
  { employeeId: "EMP103", name: "Kabir Das", department: "Ground Transport", role: "Coordinator", contactNumber: "9876500103", shift: "Evening", status: "Active" },
  { employeeId: "EMP104", name: "Meera Iyer", department: "Baggage Handling", role: "Supervisor", contactNumber: "9876500104", shift: "Evening", status: "Active" },
  { employeeId: "EMP105", name: "Dev Patel", department: "Maintenance", role: "Technician", contactNumber: "9876500105", shift: "Night", status: "Inactive" },
];

const visitors = [
  { visitorName: "Rohan Gupta", contactNumber: "9811100001", purpose: "Vendor meeting", personToVisit: "Riya Kapoor", passId: "VP-0001", passValidFrom: at(0, 9), passValidUntil: at(0, 18), status: "Active" },
  { visitorName: "Tanya Bose", contactNumber: "9811100002", purpose: "Interview", personToVisit: "Meera Iyer", passId: "VP-0002", passValidFrom: at(1, 10), passValidUntil: at(1, 13), status: "Registered" },
];

const transport = [
  { vehicleNumber: "DL01-CB-1001", vehicleType: "Cab", driverName: "Suresh Kumar", route: "T3 → Connaught Place", flightNumber: "EK 541", scheduledTime: at(0, 19, 15), status: "Scheduled" },
  { vehicleNumber: "DL01-SH-2001", vehicleType: "Shuttle", driverName: "Manoj Yadav", route: "T3 → T1 Shuttle", flightNumber: "AI 203", scheduledTime: at(0, 13, 45), status: "In Transit" },
  { vehicleNumber: "DL01-CB-1002", vehicleType: "Cab", driverName: "Imran Ali", route: "T3 → Gurugram", flightNumber: "6E 517", scheduledTime: at(0, 17, 40), status: "Scheduled" },
];

// Insert only if a record with the same unique key doesn't exist
const upsertMany = async (Model, key, docs) => {
  let added = 0;
  for (const doc of docs) {
    const exists = await Model.exists({ [key]: doc[key] });
    if (!exists) {
      await Model.create(doc);
      added += 1;
    }
  }
  console.log(`  ${Model.modelName.padEnd(15)} +${added} (of ${docs.length})`);
};

const run = async () => {
  await connectDB();

  if (RESET) {
    console.log("Reset: clearing collections...");
    await Promise.all([
      User.deleteMany({}),
      Flight.deleteMany({}),
      Luggage.deleteMany({}),
      Visitor.deleteMany({}),
      Staff.deleteMany({}),
      Transportation.deleteMany({}),
      Department.deleteMany({}),
      Announcement.deleteMany({}),
      PassengerJourney.deleteMany({}),
      ImpactRule.deleteMany({}),
      BaggageIssue.deleteMany({}),
      OperationalEvent.deleteMany({}),
      Notification.deleteMany({}),
      ActionItem.deleteMany({}),
      // Audit logs are append-only in the app; only this reset script may clear them
      AuditLog.collection.deleteMany({}),
      ChangeRequest.deleteMany({}),
      MaintenanceIssue.deleteMany({}),
      ServiceEnquiry.deleteMany({}),
    ]);
  }

  console.log("Seeding:");

  await upsertMany(Department, "code", DEPARTMENTS);

  const hashed = await bcrypt.hash(DEMO_PASSWORD, 10);
  await upsertMany(User, "email", users.map((u) => ({ ...u, password: hashed })));

  await upsertMany(Flight, "flightNumber", flights);

  // Map flightNumber -> _id for linked records
  const flightDocs = await Flight.find({
    flightNumber: { $in: flights.map((f) => f.flightNumber) },
  });
  const flightId = Object.fromEntries(flightDocs.map((f) => [f.flightNumber, f._id]));

  const link = (items) =>
    items
      .filter((i) => flightId[i.flightNumber])
      .map(({ flightNumber, ...rest }) => ({ ...rest, flight: flightId[flightNumber] }));

  // Link Neha Sharma's bag to the demo passenger account ("own luggage")
  const passengerUser = await User.findOne({ email: "passenger@sams.com" });
  const luggageDocs = link(luggage).map((l) =>
    l.passengerName === "Neha Sharma" && passengerUser ? { ...l, passenger: passengerUser._id } : l
  );
  await upsertMany(Luggage, "luggageTag", luggageDocs);
  if (passengerUser) {
    // also link it if the bag already existed from an earlier seed
    await Luggage.updateOne({ luggageTag: "TAG100001", passenger: null }, { passenger: passengerUser._id });
  }
  await upsertMany(Transportation, "vehicleNumber", link(transport));
  await upsertMany(Staff, "employeeId", staff);
  await upsertMany(Visitor, "passId", visitors);

  // Announcements: 2 published (public) + 1 draft (must NOT show publicly)
  const announcements = [
    { title: "Welcome to SAMS Airport", body: "Check the live flight board for gate and status updates.", status: "Published", publishedAt: at(0, 6) },
    { title: "Security check times", body: "Please arrive 2 hours before domestic and 3 hours before international departures.", status: "Published", publishedAt: at(0, 7) },
    { title: "Terminal 2 maintenance (draft)", body: "Internal draft — not yet published.", status: "Draft" },
  ];
  await upsertMany(Announcement, "title", announcements);

  // Demo journey for the passenger: DEL → BOM (AI 203) → BLR (AI 679)
  if (passengerUser && flightId["AI 203"] && flightId["AI 679"]) {
    const has = await PassengerJourney.exists({ passenger: passengerUser._id });
    if (!has) {
      await PassengerJourney.create({
        passenger: passengerUser._id,
        title: "Delhi to Bengaluru via Mumbai",
        segments: [
          { flight: flightId["AI 203"], order: 1 },
          { flight: flightId["AI 679"], order: 2 },
        ],
      });
    }
    console.log(`  PassengerJourney ${has ? "+0" : "+1"} (of 1)`);
  }

  // Impact rules (SRS Table 3.8)
  await upsertMany(ImpactRule, "key", DEFAULT_IMPACT_RULES);

  // Demo baggage issue for the lost bag → creates event, notifications and tasks
  const lostBag = await Luggage.findOne({ luggageTag: "TAG100003" });
  const baggageUser = await User.findOne({ email: "baggage@sams.com" });
  if (lostBag && baggageUser && !(await BaggageIssue.exists({ luggage: lostBag._id }))) {
    const issue = await BaggageIssue.create({
      flight: lostBag.flight,
      luggage: lostBag._id,
      description: "Bag not found at loading bay after check-in scan",
      severity: "High",
      reportedBy: baggageUser._id,
    });
    const flight = await Flight.findById(lostBag.flight);
    await recordAudit({
      user: { id: baggageUser._id, name: baggageUser.name, role: baggageUser.role, department: "BAGGAGE" },
      action: "ISSUE_REPORTED",
      entityType: "BaggageIssue",
      entityId: issue._id,
      after: { flight: flight?.flightNumber, bag: lostBag.luggageTag, severity: "High", description: issue.description },
    });
    await emitEvent({
      eventType: "BAGGAGE_ISSUE_REPORTED",
      entityType: "BaggageIssue",
      entityId: issue._id,
      actor: baggageUser._id,
      department: "BAGGAGE",
      correlationId: `BaggageIssue:${issue._id}`,
      payload: {
        flightNumber: flight?.flightNumber,
        severity: "High",
        tag: lostBag.luggageTag,
        passengerId: lostBag.passenger || null,
        description: issue.description,
      },
    });
    // Demo for overdue escalation (SRS F8): the Flight Ops task is already past its due time,
    // so within a minute of starting the server the Flight Ops supervisor gets an "Overdue" alert.
    await ActionItem.updateOne(
      { correlationId: `BaggageIssue:${issue._id}`, department: "FLIGHT_OPS" },
      { $set: { dueAt: new Date(Date.now() - 5 * 60000) } }
    );
    console.log("  BaggageIssue    +1 (with notifications + tasks; Flight Ops task already overdue)");
  } else {
    console.log("  BaggageIssue    +0");
  }

  // Demo approval (SRS F6): Flight Ops asks to cancel 6E 2041 → waits for Central Admin
  const opsUser = await User.findOne({ email: "flightops@sams.com" });
  const toCancel = await Flight.findOne({ flightNumber: "6E 2041" });
  if (opsUser && toCancel && !(await ChangeRequest.exists({ entityId: toCancel._id }))) {
    const req = flightChange(toCancel, { status: "Cancelled" });
    await createChangeRequest({
      type: req.type,
      entityType: "Flight",
      entity: toCancel,
      summary: req.summary,
      changes: req.changes,
      current: req.current,
      user: { id: opsUser._id, name: opsUser.name, role: opsUser.role, department: opsUser.department },
    });
    console.log("  ChangeRequest   +1 (pending: Cancel 6E 2041)");
  } else {
    console.log("  ChangeRequest   +0");
  }

  // Phase 8 demo: jet bridge at gate B6 is broken → Flight Ops + Ground Transport alerted, tasks created
  const mntUser = await User.findOne({ email: "maintenance@sams.com" });
  const b6Flight = await Flight.findOne({ flightNumber: "AI 679" });
  if (mntUser && !(await MaintenanceIssue.exists({ gate: "B6" }))) {
    const mi = await MaintenanceIssue.create({
      equipment: "Jet bridge",
      location: "Terminal 3, pier B",
      gate: "B6",
      flight: b6Flight?._id || null,
      description: "Hydraulic fault — bridge cannot dock with the aircraft",
      severity: "High",
      reportedBy: mntUser._id,
    });
    await recordAudit({
      user: { id: mntUser._id, name: mntUser.name, role: mntUser.role, department: "MAINTENANCE" },
      action: "ISSUE_REPORTED",
      entityType: "MaintenanceIssue",
      entityId: mi._id,
      after: { equipment: mi.equipment, location: mi.location, gate: "B6", flight: b6Flight?.flightNumber || null, severity: "High" },
    });
    await emitEvent({
      eventType: "MAINTENANCE_ISSUE_REPORTED",
      entityType: "MaintenanceIssue",
      entityId: mi._id,
      actor: mntUser._id,
      department: "MAINTENANCE",
      correlationId: `MaintenanceIssue:${mi._id}`,
      payload: { equipment: mi.equipment, location: mi.location, gate: "B6", severity: "High", flightNumber: b6Flight?.flightNumber || null, description: mi.description },
    });
    console.log("  MaintenanceIssue +1 (gate B6 jet bridge → Flight Ops + Ground Transport alerted)");
  } else {
    console.log("  MaintenanceIssue +0");
  }

  // Phase 8 demo: an open enquiry from the demo passenger
  if (passengerUser && !(await ServiceEnquiry.exists({ passenger: passengerUser._id }))) {
    await ServiceEnquiry.create({
      passenger: passengerUser._id,
      subject: "Wheelchair assistance",
      message: "Can I get wheelchair assistance at the gate for my mother?",
      flight: flightId["AI 203"] || null,
    });
    console.log("  ServiceEnquiry  +1");
  } else {
    console.log("  ServiceEnquiry  +0");
  }  

  console.log(`\nDone. Demo logins (password: ${DEMO_PASSWORD}):`);
  users.forEach((u) =>
    console.log(`  ${(u.role + (u.department ? ` (${u.department})` : "")).padEnd(42)} ${u.email}`)
  );
  console.log("\nTip: run `npm run migrate:roles` once to convert old accounts to the new roles.");

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error("Seed failed:", err.message);
  await mongoose.disconnect();
  process.exit(1);
});