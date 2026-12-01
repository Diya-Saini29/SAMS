/**
 * SAMS performance check (SRS NFR-1 and NFR-3).
 *   npm run measure            (backend must be running, demo data seeded)
 *
 * NFR-1: 50 users at the same time; 95% of API requests should finish within 1 second.
 * NFR-3: a qualifying event should produce its notifications within 5 seconds.
 *        This step reports a real Low-severity baggage issue (it shows up in the app as
 *        "Performance check (NFR-3)"); run `npm run seed:reset` afterwards for a clean demo.
 * NFR-2 (first page load < 3 s) is measured in the browser: DevTools → Network → reload.
 */
const BASE = process.env.MEASURE_URL || "http://localhost:5000/api";
const PASSWORD = process.env.MEASURE_PASSWORD || "Sams@123";
const CONCURRENCY = 50;
const ROUNDS = 4; // 50 users × 4 requests = 200 requests per endpoint

const login = async (email) => {
  const r = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Login failed for ${email}: ${j.message}`);
  return j.data.token;
};

const timed = async (url, token) => {
  const start = performance.now();
  const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  await r.arrayBuffer();
  return { ms: performance.now() - start, ok: r.ok };
};

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};

const loadTest = async (label, path, token) => {
  const times = [];
  let failed = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const batch = await Promise.all(Array.from({ length: CONCURRENCY }, () => timed(`${BASE}${path}`, token)));
    batch.forEach((b) => (b.ok ? times.push(b.ms) : (failed += 1)));
  }
  const p95 = percentile(times, 95);
  const pass = p95 <= 1000 && failed === 0;
  console.log(`  ${label.padEnd(34)} p95 ${p95.toFixed(0).padStart(5)} ms   median ${percentile(times, 50).toFixed(0).padStart(4)} ms   failed ${failed}   ${pass ? "PASS" : "FAIL"}`);
  return pass;
};

const run = async () => {
  console.log(`SAMS performance check against ${BASE}\n`);

  console.log(`NFR-1 — ${CONCURRENCY} concurrent users, ${CONCURRENCY * ROUNDS} requests per endpoint (target p95 ≤ 1000 ms)`);
  const adminToken = await login("admin@sams.com");
  const results = [
    await loadTest("GET /public/flights (no login)", "/public/flights"),
    await loadTest("GET /flights (admin)", "/flights", adminToken),
    await loadTest("GET /incidents (admin)", "/incidents", adminToken),
  ];

  console.log("\nNFR-3 — baggage issue → Baggage Handling notification (target ≤ 5000 ms)");
  const baggageToken = await login("baggage@sams.com");
  const flights = await (await fetch(`${BASE}/flights`, { headers: { Authorization: `Bearer ${baggageToken}` } })).json();
  const flight = flights.data?.[0];
  if (!flight) throw new Error("No flights found — run npm run seed first");

  const before = new Date();
  const start = performance.now();
  const created = await fetch(`${BASE}/baggage-issues`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${baggageToken}` },
    body: JSON.stringify({ flight: flight._id, description: "Performance check (NFR-3)", severity: "Low" }),
  });
  if (!created.ok) throw new Error(`Could not report the test issue: ${(await created.json()).message}`);

  let eventMs = null;
  while (performance.now() - start < 10000) {
    const r = await fetch(`${BASE}/notifications?limit=20`, { headers: { Authorization: `Bearer ${baggageToken}` } });
    const list = (await r.json()).data || [];
    if (list.some((n) => new Date(n.createdAt) >= before && /Performance check/.test(n.message))) {
      eventMs = performance.now() - start;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const eventPass = eventMs !== null && eventMs <= 5000;
  console.log(`  ${"Event → notification".padEnd(34)} ${eventMs === null ? "not seen within 10 s" : `${eventMs.toFixed(0)} ms`}   ${eventPass ? "PASS" : "FAIL"}`);

  const allPass = results.every(Boolean) && eventPass;
  console.log(`\n${allPass ? "All checks passed." : "Some checks failed — see above."} Record these numbers in the test report.`);
  process.exit(allPass ? 0 : 1);
};

run().catch((error) => {
  console.error("Measurement failed:", error.message);
  process.exit(1);
});