/**
 * SAMS automated API test (SRS test cases TC-01 to TC-16 + security fixes).
 *
 *   1. npm run seed:reset      (fresh demo data — this test changes it)
 *   2. npm run dev             (backend running, in another terminal)
 *   3. npm run test:api
 *   4. npm run seed:reset      (optional: clean demo data again afterwards)
 *
 * It talks to the running backend over HTTP, exactly like the frontend does.
 * Two checks (TC-07, TC-13) also look inside the database through Mongoose.
 * Exit code 0 = all passed, 1 = something failed.
 */
require("dotenv").config();
const mongoose = require("mongoose");

const BASE = process.env.TEST_API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
const PASSWORD = "Sams@123";

// ---------------- small helpers ----------------
const results = [];
const check = (id, name, ok, detail = "") => {
  results.push({ id, ok });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${id.padEnd(8)} ${name}${detail ? `  (${detail})` : ""}`);
};
const section = (title) => console.log(`\n${title}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One HTTP call. Returns { status, body }.
const call = async (method, path, token, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, body: json };
};

const login = async (user) => {
  const r = await call("POST", "/auth/login", null, { email: `${user}@sams.com`, password: PASSWORD });
  return r.body?.data?.token || null;
};

// ---------------- the tests ----------------
const run = async () => {
  console.log(`SAMS API test against ${BASE}`);

  // Is the backend up?
  try { await fetch(BASE.replace(/\/api$/, "/")); } catch {
    console.log("\nThe backend is not running. Start it with `npm run dev` in another terminal.");
    process.exit(1);
  }

  const T = {};
  for (const u of ["admin", "superadmin", "flightops", "flightops.supervisor", "baggage", "transport", "transport.supervisor", "maintenance", "passenger.services", "passenger"]) {
    T[u] = await login(u);
  }
  if (Object.values(T).some((t) => !t)) {
    console.log("\nDemo accounts could not log in. Run `npm run seed:reset` first.");
    process.exit(1);
  }

  // Fresh demo data? (seed: AI 203 Boarding at gate A3, pending cancel of 6E 2041)
  const flights = (await call("GET", "/flights", T.flightops)).body.data;
  const ai203 = flights.find((f) => f.flightNumber === "AI 203");
  const fnum = (n) => flights.find((f) => f.flightNumber === n);
  const pending = (await call("GET", "/change-requests?status=pending", T.admin)).body.data;
  if (!ai203 || ai203.status !== "Boarding" || ai203.gate !== "A3" || !pending.some((c) => /6E 2041/.test(c.summary))) {
    console.log("\nThe demo data is not fresh (an earlier test run changed it). Run `npm run seed:reset`, then try again.");
    process.exit(1);
  }

  section("Login and roles (F1)");
  let r = await call("POST", "/flights", null, { flightNumber: "X 1" });
  const r2 = await call("PUT", `/flights/${ai203._id}`, null, { gate: "Z9" });
  check("TC-01", "no login → cannot create/update a flight", r.status === 401 && r2.status === 401, `${r.status}/${r2.status}`);

  const email = `test.${Date.now()}@example.com`;
  r = await call("POST", "/auth/register", null, { name: "Test Passenger", email, password: "secret1", role: "central_admin" });
  check("TC-02", "register with role=central_admin → still a passenger", r.status === 201 && r.body.data.user.role === "passenger", r.body?.data?.user?.role);
  const otherPax = r.body.data.token;

  const me = (await call("GET", "/auth/me", T.baggage)).body.user;
  check("TC-03", "baggage staff → own department", me.role === "department_staff" && me.department === "BAGGAGE", me.department);

  section("Permissions (F2)");
  r = await call("PUT", `/flights/${ai203._id}`, T.baggage, { gate: "Z9" });
  const gateNow = (await call("GET", `/flights/${ai203._id}`, T.flightops)).body.data.gate;
  check("TC-04", "baggage staff cannot change a flight gate", r.status === 403 && gateNow === "A3", `${r.status}, gate ${gateNow}`);

  const bags = (await call("GET", "/luggage", T.baggage)).body.data;
  r = await call("GET", `/luggage/${bags[0]._id}`, otherPax);
  check("TC-05", "passenger cannot open another passenger's bag", r.status === 404, `${r.status}`);
  const foBags = (await call("GET", "/luggage", T.flightops)).body.data;
  check("FIELDS", "Flight Ops sees bags without passenger names", foBags.every((b) => !("passengerName" in b)));

  section("Events, notifications, tasks (F5)");
  const bag = bags.find((b) => b.luggageTag === "TAG100001") || bags[0];
  r = await call("POST", "/baggage-issues", T.baggage, { flight: bag.flight._id || bag.flight, luggage: bag._id, description: "Automated test: torn strap", severity: "High" });
  const issueId = r.body?.data?._id;
  const incidents = (await call("GET", "/incidents", T.admin)).body.data || [];
  check("TC-06", "baggage issue saved and shows as an incident", r.status === 201 && JSON.stringify(incidents).includes(issueId), `${r.status}`);
  const foTask = (await call("GET", "/action-items", T.flightops)).body.data.find((t) => t.entityId === issueId);
  check("TC-06b", "High issue creates a Flight Ops task", Boolean(foTask), foTask?.title || "no task");

  const note = (await call("GET", "/notifications", T.flightops)).body.data.find((n) => n.entityId === issueId);
  r = await call("POST", `/notifications/${note?._id}/acknowledge`, T.flightops);
  const taskAfter = (await call("GET", "/action-items", T.flightops)).body.data.find((t) => t.entityId === issueId);
  check("TC-08", "acknowledging the alert does not close the task", r.status === 200 && taskAfter.status === "Open", taskAfter?.status);

  section("Approvals (F6)");
  const f517 = fnum("6E 517");
  r = await call("PUT", `/flights/${f517._id}`, T.flightops, { status: "Cancelled", updatedAt: f517.updatedAt });
  const f517After = (await call("GET", `/flights/${f517._id}`, T.flightops)).body.data;
  check("TC-09", "cancel → pending, flight unchanged", r.status === 202 && r.body.pending && f517After.status === "Scheduled", `${r.status}, ${f517After.status}`);
  const crId = r.body?.data?._id;
  r = await call("POST", `/change-requests/${crId}/approve`, T.flightops);
  check("TC-10", "requester cannot approve own request", r.status === 403, `${r.status}`);
  r = await call("POST", `/change-requests/${crId}/reject`, T.admin, {});
  check("REJECT", "reject without a reason is refused", r.status === 400, `${r.status}`);
  r = await call("POST", `/change-requests/${crId}/approve`, T.admin, { note: "Automated test" });
  const f517Final = (await call("GET", `/flights/${f517._id}`, T.flightops)).body.data;
  check("APPROVE", "Central Admin approves → change applied", r.status === 200 && f517Final.status === "Cancelled", f517Final.status);

  const ek = fnum("EK 541");
  r = await call("PUT", `/flights/${ek._id}`, T.flightops, { status: "Cancelled", urgentReason: "test" });
  check("URGENT1", "staff cannot use the urgent path", r.status === 403, `${r.status}`);
  r = await call("PUT", `/flights/${ek._id}`, T["flightops.supervisor"], { status: "Cancelled", urgentReason: "Automated test" });
  check("URGENT2", "Flight Ops supervisor urgent change applies", r.status === 200 && r.body.urgent, `${r.status}`);
  const urgentCr = (await call("GET", "/change-requests?status=pending", T.admin)).body.data.find((c) => c.status === "Urgent-applied" && String(c.entityId) === ek._id);
  r = await call("POST", `/change-requests/${urgentCr?._id}/review`, T.admin, { note: "ok" });
  check("URGENT3", "Central Admin post-reviews the urgent change", r.status === 200, `${r.status}`);

  const ride = (await call("GET", "/transportation", T.transport)).body.data.find((t) => t.vehicleNumber === "DL01-CB-1002");
  r = await call("DELETE", `/transportation/${ride._id}`, T.transport);
  r = await call("POST", `/change-requests/${r.body?.data?._id}/approve`, T["transport.supervisor"]);
  check("DELEGATE", "Ground Transport supervisor approves a transport delete", r.status === 200, `${r.status}`);

  section("Incident timeline + audit (F7)");
  r = await call("GET", `/incidents/${encodeURIComponent(`BaggageIssue:${issueId}`)}/timeline`, T.admin);
  const tl = r.body?.data?.items || [];
  const timeOf = (e) => new Date(e.at).getTime();
  const ordered = tl.every((e, i) => i === 0 || timeOf(tl[i - 1]) <= timeOf(e));
  check("TC-11", "timeline has entries in time order", r.status === 200 && tl.length >= 3 && ordered, `${tl.length} entries`);
  r = await call("GET", `/incidents/${encodeURIComponent(`BaggageIssue:${issueId}`)}/timeline`, T.transport);
  check("TC-11b", "uninvolved department cannot open it", r.status === 403 || r.status === 404, `${r.status}`);
  r = await call("GET", "/audit-logs", T.flightops);
  check("AUDIT", "audit log is Central Admin only", r.status === 403, `${r.status}`);

  section("Escalation (F8)");
  // The seed creates one Flight Ops task that is already overdue; the server checks every ESCALATION_CHECK_SECONDS.
  let supAlert = [];
  for (let i = 0; i < 15 && !supAlert.length; i += 1) {
    supAlert = (await call("GET", "/notifications", T["flightops.supervisor"])).body.data.filter((n) => /^Overdue/.test(n.title));
    if (!supAlert.length) await sleep(5000);
  }
  const staffAlert = (await call("GET", "/notifications", T.flightops)).body.data.filter((n) => /^Overdue/.test(n.title));
  check("TC-12", "overdue task alerts the supervisor (not staff)", supAlert.length >= 1 && staffAlert.length === 0, `supervisor ${supAlert.length}, staff ${staffAlert.length}`);
  const overdueTask = (await call("GET", "/action-items", T["flightops.supervisor"])).body.data.find((t) => t.overdueAt && t.status !== "Resolved");
  r = await call("PATCH", `/action-items/${overdueTask?._id}`, T["flightops.supervisor"], { status: "Resolved", resolution: "Automated test" });
  check("TC-13", "supervisor resolves the overdue task", r.status === 200 && r.body.data.status === "Resolved", `${r.status}`);

  section("Public portal + passengers (F4)");
  const pub = (await call("GET", "/public/announcements")).body.data;
  const all = (await call("GET", "/announcements", T.admin)).body.data;
  const drafts = all.filter((a) => a.status !== "Published").map((a) => a._id);
  check("TC-14", "unpublished announcements are not public", drafts.length > 0 && pub.every((a) => !drafts.includes(a._id)));
  const pt = (await call("GET", "/public/transport")).body.data;
  check("PUBLIC", "public transport hides driver and vehicle number", pt.every((t) => !t.driverName && !t.vehicleNumber));

  const fresh = (await call("GET", `/flights/${ai203._id}`, T.flightops)).body.data;
  const s1 = await call("PUT", `/flights/${ai203._id}`, T.flightops, { gate: "A4", updatedAt: fresh.updatedAt });
  const s2 = await call("PUT", `/flights/${ai203._id}`, T["flightops.supervisor"], { gate: "A5", updatedAt: fresh.updatedAt });
  const kept = (await call("GET", `/flights/${ai203._id}`, T.flightops)).body.data.gate;
  check("TC-15", "stale edit → 409, newer data kept", s1.status === 200 && s2.status === 409 && kept === "A4", `${s1.status}/${s2.status}, gate ${kept}`);

  const now203 = (await call("GET", `/flights/${ai203._id}`, T.flightops)).body.data;
  r = await call("PUT", `/flights/${ai203._id}`, T.flightops, { status: "Delayed", updatedAt: now203.updatedAt });
  await sleep(500);
  const paxAlert = (await call("GET", "/notifications", T.passenger)).body.data.filter((n) => /delayed/i.test(n.title));
  const otherAlert = (await call("GET", "/notifications", otherPax)).body.data.filter((n) => /delayed/i.test(n.title));
  check("TC-16", "only the passenger with a journey on AI 203 is alerted", r.status === 200 && paxAlert.length >= 1 && otherAlert.length === 0, `journey passenger ${paxAlert.length}, other ${otherAlert.length}`);

  section("Users (F1, F6)");
  const users = (await call("GET", "/admin/users", T.admin)).body.data;
  const bgUser = users.find((u) => u.email === "baggage@sams.com");
  r = await call("PATCH", `/admin/users/${bgUser._id}`, T.admin, { role: "department_supervisor" });
  check("ROLE1", "role change waits for approval", r.status === 202, `${r.status}`);
  r = await call("POST", "/admin/users", T.admin, { name: "x", email: `ca.${Date.now()}@example.com`, password: "secret1", role: "central_admin" });
  check("ROLE2", "Central Admin cannot create another Central Admin", r.status === 403, `${r.status}`);
  const self = users.find((u) => u.email === "admin@sams.com");
  r = await call("PATCH", `/admin/users/${self._id}`, T.admin, { active: false });
  check("ROLE3", "admin cannot deactivate themself", r.status === 403, `${r.status}`);
  const ps = users.find((u) => u.email === "passenger.services@sams.com");
  await call("PATCH", `/admin/users/${ps._id}`, T.admin, { active: false });
  r = await call("GET", "/auth/me", T["passenger.services"]);
  await call("PATCH", `/admin/users/${ps._id}`, T.admin, { active: true });
  check("DEACT", "deactivated user is blocked immediately", r.status === 401, `${r.status}`);

  section("Maintenance + Passenger Services (Phase 8)");
  const f679 = fnum("AI 679");
  r = await call("POST", "/maintenance-issues", T.maintenance, { equipment: "Escalator", location: "T1", gate: "B6", flight: f679._id, severity: "High", description: "Automated test" });
  const mId = r.body?.data?._id;
  const gateTask = (await call("GET", "/action-items", T.flightops)).body.data.find((t) => t.entityId === mId);
  check("P8-MNT", "gate maintenance issue → Flight Ops 'Reassign gate' task", r.status === 201 && /gate/i.test(gateTask?.title || ""), gateTask?.title || `${r.status}`);
  r = await call("POST", "/enquiries", T.passenger, { subject: "Automated test", message: "Need a wheelchair" });
  const eId = r.body?.data?._id;
  T["passenger.services"] = await login("passenger.services");
  r = await call("PATCH", `/enquiries/${eId}`, T["passenger.services"], { reply: "Arranged", status: "Answered" });
  await sleep(300);
  const replyAlert = (await call("GET", "/notifications", T.passenger)).body.data.filter((n) => /Automated test/.test(n.title));
  check("P8-ENQ", "Passenger Services reply notifies the passenger", r.status === 200 && replyAlert.length >= 1, `${r.status}`);
  r = await call("GET", "/enquiries", otherPax);
  check("P8-ENQ2", "another passenger cannot see the enquiry", r.status === 200 && r.body.data.length === 0);

  section("Security fixes (Steps 1–8)");
  const f372 = fnum("SG 372");
  await call("PUT", `/flights/${f372._id}`, T.flightops, { $set: { status: "Cancelled" } });
  const f372After = (await call("GET", `/flights/${f372._id}`, T.flightops)).body.data;
  check("SEC-1", "hidden $set cannot cancel a flight without approval", f372After.status === "Delayed", f372After.status);
  r = await call("POST", "/flights", T.flightops, { flightNumber: `TST ${Date.now() % 10000}`, airline: "Test", origin: "DEL", destination: "BOM", departureTime: new Date(Date.now() + 864e5), arrivalTime: new Date(Date.now() + 9e7), _id: "000000000000000000000001", createdAt: "2000-01-01" });
  check("SEC-2", "client cannot choose _id or createdAt", r.status === 201 && r.body.data._id !== "000000000000000000000001" && !r.body.data.createdAt.startsWith("2000"));
  const bag2 = bags.find((b) => b.luggageTag === "TAG100002");
  await call("PUT", `/luggage/${bag2._id}`, T.baggage, { $set: { location: "HACK" } });
  const bag2After = (await call("GET", `/luggage/${bag2._id}`, T.baggage)).body.data;
  check("SEC-3", "hidden $set ignored on luggage", bag2After.location !== "HACK", bag2After.location);
  r = await call("POST", "/auth/login", null, { email: { $gt: "" }, password: "x" });
  check("SEC-4", "login rejects an injected email object", r.status === 401 || r.status === 400, `${r.status}`);

  for (const p of ["flights", "luggage", "transportation", "visitors", "staff"]) {
    r = await call("GET", `/${p}/abc`, T.superadmin);
    check("ID-404", `bad id on /${p} → 404`, r.status === 404 && !/Cast to/.test(r.body?.message || ""), `${r.status}`);
  }
  r = await call("POST", "/auth/login", null, '{"email": bad');
  check("ERR-1", "broken JSON → short JSON error (no stack trace)", r.status === 400 && r.body?.message === "Request body is not valid JSON", `${r.status}`);
  r = await call("GET", "/nothing-here", null);
  check("ERR-2", "unknown route → JSON 404", r.status === 404 && r.body?.success === false, `${r.status}`);

  const v = (await call("POST", "/visitors", T.admin, { visitorName: "Audit Test", contactNumber: "1", purpose: "Meeting", personToVisit: "Ops", passId: `TEST-${Date.now()}`, passValidFrom: new Date().toISOString(), passValidUntil: new Date(Date.now() + 864e5).toISOString() })).body.data;
  await call("PUT", `/visitors/${v._id}`, T.admin, { purpose: "Interview" });
  const vLogs = (await call("GET", "/audit-logs?entityType=Visitor", T.admin)).body.data.filter((l) => l.entityId === v._id).map((l) => l.action);
  check("AUDIT-V", "visitor create + update are in the audit log", vLogs.includes("VISITOR_CREATED") && vLogs.includes("VISITOR_UPDATED"), vLogs.join(", "));

  // ---------------- database checks ----------------
  section("Database checks (TC-07, TC-13)");
  await mongoose.connect(process.env.MONGO_URI, { tls: true, tlsAllowInvalidCertificates: process.env.DB_ALLOW_INVALID_CERTS === "true" });
  const OperationalEvent = require("../models/OperationalEvent");
  const Notification = require("../models/Notification");
  const ActionItem = require("../models/ActionItem");
  const { processEvent } = require("../services/eventService");
  const { checkOverdueTasks } = require("../services/escalationService");

  const [n0, a0] = await Promise.all([Notification.countDocuments(), ActionItem.countDocuments()]);
  const events = await OperationalEvent.find({});
  for (const e of events) await processEvent(e); // process every event a second time
  const [n1, a1] = await Promise.all([Notification.countDocuments(), ActionItem.countDocuments()]);
  check("TC-07", "processing events twice creates no duplicates", n0 === n1 && a0 === a1, `${events.length} events; notifications ${n0}→${n1}, tasks ${a0}→${a1}`);

  const resolved = await ActionItem.findById(overdueTask?._id);
  await checkOverdueTasks(new Date(Date.now() + 31 * 60000)); // pretend 31 minutes passed
  const resolvedLater = await ActionItem.findById(overdueTask?._id);
  check("TC-13b", "resolved task is never escalated further", resolved && resolvedLater.escalationLevel === resolved.escalationLevel, `level ${resolved?.escalationLevel}→${resolvedLater?.escalationLevel}`);
  await mongoose.disconnect();

  // ---------------- summary ----------------
  const failed = results.filter((x) => !x.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ` — FAILED: ${failed.map((x) => x.id).join(", ")}` : ""}`);
  console.log("The demo data was changed by this test. Run `npm run seed:reset` for a clean demo.");
  process.exit(failed.length ? 1 : 0);
};

run().catch(async (error) => {
  console.error("\nTest run stopped with an error:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});