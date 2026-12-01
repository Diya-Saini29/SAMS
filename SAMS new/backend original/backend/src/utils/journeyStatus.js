/**
 * Works out what a passenger should be told about a journey (SRS FR-4.3, FR-4.4).
 *
 * IMPORTANT (SRS 2.8 / 4.5): a delay does NOT prove a missed connection.
 * We only ever say "may be affected" (potential impact) — never "missed".
 */
const MIN_CONNECTION_MINUTES = 45;

const minutesBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);

// segments: [{ order, flight: {flightNumber, status, departureTime, arrivalTime, ...} }] sorted by order
const journeyStatus = (segments) => {
  const alerts = [];
  const flights = segments.map((s) => s.flight).filter(Boolean);

  flights.forEach((f, i) => {
    const next = flights[i + 1];

    if (f.status === "Cancelled") {
      alerts.push({
        level: "danger",
        flight: f.flightNumber,
        message: `${f.flightNumber} is cancelled. Please contact the airline or service desk for rebooking options.`,
      });
      return;
    }

    if (f.status === "Delayed") {
      alerts.push({
        level: "warn",
        flight: f.flightNumber,
        message: next
          ? `${f.flightNumber} is delayed. Your connection to ${next.flightNumber} may be affected — we will update you when this is confirmed.`
          : `${f.flightNumber} is delayed. Check the flight board for the latest time.`,
      });
    }

    if (next && next.status !== "Cancelled") {
      const layover = minutesBetween(f.arrivalTime, next.departureTime);
      if (layover < MIN_CONNECTION_MINUTES) {
        alerts.push({
          level: "info",
          flight: next.flightNumber,
          message: `Tight connection: ${Math.max(layover, 0)} min between ${f.flightNumber} and ${next.flightNumber}.`,
        });
      }
    }
  });

  let state = "On track";
  if (alerts.some((a) => a.level === "warn")) state = "Potential impact";
  if (alerts.some((a) => a.level === "danger")) state = "Disrupted";

  return { state, alerts };
};

module.exports = { journeyStatus, MIN_CONNECTION_MINUTES };