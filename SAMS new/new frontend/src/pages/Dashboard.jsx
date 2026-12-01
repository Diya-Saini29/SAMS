import { useEffect, useMemo, useState } from "react";

import {
  Plane,
  BriefcaseBusiness,
  Users,
  Bus,
  UserRound,
  BarChart3,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

import { useNavigate } from "react-router-dom";

import {
  flightsApi,
  luggageApi,
  visitorsApi,
  staffApi,
  transportApi,
} from "../lib/api";

import { useAuth } from "../context/AuthContext";

import StatCard from "../components/StatCard";
import SectionCard from "../components/SectionCard";
import AdminOverview from "../components/AdminOverview";

const palette = ["#B4B4B8", "#C7C8CC", "#E3E1D9", "#F2EFE5"];

// Shown ONLY when the database has no flights — always labelled "Demo data"
const demoFlights = [
  { flightNumber: "AI 203", airline: "Air India", origin: "DEL", destination: "BOM", gate: "A3", status: "Boarding", departureTime: "2025-04-15T14:30:00", arrivalTime: "2025-04-15T16:50:00" },
  { flightNumber: "6E 517", airline: "IndiGo", origin: "BLR", destination: "DEL", gate: "B1", status: "Scheduled", departureTime: "2025-04-15T15:10:00", arrivalTime: "2025-04-15T17:25:00" },
  { flightNumber: "SG 372", airline: "SpiceJet", origin: "CCU", destination: "BLR", gate: "C4", status: "Delayed", departureTime: "2025-04-15T16:20:00", arrivalTime: "2025-04-15T19:10:00" },
  { flightNumber: "EK 541", airline: "Emirates", origin: "DXB", destination: "DEL", gate: "A1", status: "Scheduled", departureTime: "2025-04-15T17:05:00", arrivalTime: "2025-04-15T18:45:00" },
  { flightNumber: "AI 679", airline: "Air India", origin: "MAA", destination: "DEL", gate: "B6", status: "Boarding", departureTime: "2025-04-15T18:10:00", arrivalTime: "2025-04-15T20:35:00" },
];

const demoHourly = [1, 2, 3, 4, 4, 3, 2, 2, 3, 3, 4, 3, 2, 1];

const statusClass = (status) =>
  ({
    Scheduled: "status-blue",
    Boarding: "status-green",
    Delayed: "status-orange",
    Departed: "status-gray",
    Arrived: "status-green",
    Cancelled: "status-red",
  }[status] || "status-gray");

const time = (date) =>
  new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const isToday = (value) => {
  const d = new Date(value);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

const DemoTag = ({ label = "Demo data" }) => <span className="demo-tag">{label}</span>;

export default function Dashboard() {
  const { user, can } = useAuth();
  const navigate = useNavigate();

  const firstName = (user?.name || "there").split(" ")[0];

  const [data, setData] = useState({ f: [], l: [], v: [], s: [], t: [] });

  useEffect(() => {
    let live = true;

    // allSettled: a role without access to one module still sees the rest
    Promise.allSettled([
      flightsApi.list(),
      luggageApi.list(),
      visitorsApi.list(),
      staffApi.list(),
      transportApi.list(),
    ]).then((results) => {
      if (!live) return;

      const getData = (index) =>
        results[index].status === "fulfilled"
          ? results[index].value.data.data || []
          : [];

      setData({
        f: getData(0),
        l: getData(1),
        v: getData(2),
        s: getData(3),
        t: getData(4),
      });
    });

    return () => {
      live = false;
    };
  }, []);

  // ---------- Real numbers from the database ----------
  const usingDemoFlights = data.f.length === 0;
  const flights = usingDemoFlights ? demoFlights : data.f;

  const flightsToday = data.f.filter((f) => isToday(f.departureTime));
  const delayedToday = flightsToday.filter((f) => f.status === "Delayed").length;

  const bagCount = data.l.length;
  const lostBags = data.l.filter((b) => b.status === "lost").length;

  const activeVisitors = data.v.filter((v) => v.status === "Active").length;

  const activeStaff = data.s.filter((s) => s.status === "Active").length;

  const liveTransport = data.t.filter((t) => t.status !== "Cancelled");
  const inTransit = data.t.filter((t) => t.status === "In Transit").length;
  const transportPct = pct(inTransit, liveTransport.length);

  // Departures per hour today (06:00–19:00)
  const hourly = useMemo(() => {
    const hours = Array.from({ length: 14 }, (_, i) => i + 6);
    if (usingDemoFlights) {
      return hours.map((h, i) => ({ time: `${h}:00`, value: demoHourly[i] }));
    }
    return hours.map((h) => ({
      time: `${h}:00`,
      value: flightsToday.filter((f) => new Date(f.departureTime).getHours() === h).length,
    }));
  }, [data.f]); // eslint-disable-line react-hooks/exhaustive-deps

  // Baggage status breakdown
  const usingDemoBags = bagCount === 0;
  const pie = useMemo(() => {
    if (usingDemoBags) {
      return [
        { name: "Checked In", value: 58 },
        { name: "In Transit", value: 26 },
        { name: "Arrived / Claimed", value: 12 },
        { name: "Lost", value: 4 },
      ];
    }
    const count = (...st) => data.l.filter((b) => st.includes(b.status)).length;
    return [
      { name: "Checked In", value: pct(count("checked-in"), bagCount) },
      { name: "In Transit", value: pct(count("in-transit"), bagCount) },
      { name: "Arrived / Claimed", value: pct(count("arrived", "claimed"), bagCount) },
      { name: "Lost", value: pct(count("lost"), bagCount) },
    ];
  }, [data.l]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="dashboard fade-in">
      {/* ================= WELCOME ================= */}
      <div className="welcome">
        <div>
          <h1>Welcome back, {firstName}!</h1>
          <p>Here's what's happening at the airport today.</p>
        </div>

        <div className="quote">
          “Connecting People,
          <br />
          Creating Possibilities”
          <Plane size={27} />
        </div>
      </div>
      {/* ================= ADMIN OVERVIEW (SRS FR-9.3) ================= */}
      {can("overview", "read") && <AdminOverview />}
      {/* ================= STAT CARDS ================= */}
      <div className="stats-grid">
        <StatCard
          icon={Plane}
          label="Flights Today"
          value={flightsToday.length}
          note={`${delayedToday} delayed · ${data.f.length} total`}
          kind="blue"
        >
          <div className="trend-line">
            <span /><span /><span /><span /><span /><span /><span /><span />
          </div>
        </StatCard>

        <StatCard
          icon={BriefcaseBusiness}
          label="Baggage Handled"
          value={bagCount.toLocaleString()}
          note={`${lostBags} reported lost`}
          kind="gray"
        >
          <div className="mini-bars">
            <i /><i /><i /><i />
          </div>
        </StatCard>

        <StatCard
          icon={Users}
          label="Active Visitors"
          value={activeVisitors.toLocaleString()}
          note={`${data.v.length} passes issued`}
          kind="sand"
        >
          <div className="mini-bars warm">
            <i /><i /><i /><i />
          </div>
        </StatCard>

        <StatCard
          icon={Bus}
          label="Transport Utilization"
          value={`${transportPct}%`}
          note={`${inTransit} of ${liveTransport.length} services in transit`}
          kind="cream"
        >
          <div
            className="donut-small"
            style={{
              background: `conic-gradient(#aeb7c2 0 ${transportPct}%, #d8d8d4 ${transportPct}% 100%)`,
            }}
          />
        </StatCard>
      </div>

      {/* ================= MAIN DASHBOARD ================= */}
      <div className="dashboard-main">
        {/* LIVE FLIGHTS */}
        <SectionCard
          title={<>Live Flight Schedule{usingDemoFlights && <DemoTag />}</>}
          icon={Plane}
          action={
            <button className="view-all" onClick={() => navigate("/flights")} type="button">
              View All
            </button>
          }
        >
          <div className="flight-table-scroll">
            <table className="flight-table">
              <thead>
                <tr>
                  <th>Flight</th>
                  <th>Airline</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Gate</th>
                  <th>Status</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                </tr>
              </thead>
              <tbody>
                {flights.slice(0, 5).map((flight, index) => (
                  <tr key={flight._id || flight.flightNumber || index}>
                    <td className="flight-name">{flight.flightNumber}</td>
                    <td>{flight.airline}</td>
                    <td>{flight.origin}</td>
                    <td>{flight.destination}</td>
                    <td>{flight.gate || "—"}</td>
                    <td>
                      <span className={`status ${statusClass(flight.status)}`}>
                        {flight.status === "Scheduled" ? "On Time" : flight.status}
                      </span>
                    </td>
                    <td>{time(flight.departureTime)}</td>
                    <td>{time(flight.arrivalTime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* ================= RIGHT SIDE ================= */}
        <div className="side-stack">
          {/* DEPARTURES BY HOUR */}
          <SectionCard
            title={<>Departures by Hour{usingDemoFlights && <DemoTag />}</>}
            icon={BarChart3}
            action={<span className="select-chip">Today</span>}
          >
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourly} margin={{ top: 6, right: 5, left: -24, bottom: 0 }}>
                  <XAxis dataKey="time" fontSize={10} tickLine={false} axisLine={{ stroke: "#d8dce2" }} />
                  <YAxis fontSize={10} tickLine={false} axisLine={{ stroke: "#d8dce2" }} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgba(199,200,204,.16)" }} formatter={(v) => [v, "Flights"]} />
                  <Bar dataKey="value" fill="#B4B4B8" radius={[3, 3, 0, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          {/* BAGGAGE STATUS */}
          <SectionCard
            title={<>Baggage Status{usingDemoBags && <DemoTag />}</>}
            icon={BriefcaseBusiness}
            action={<span className="select-chip">All</span>}
          >
            <div className="baggage-box">
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pie}
                      dataKey="value"
                      innerRadius={42}
                      outerRadius={65}
                      paddingAngle={1}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {pie.map((item, index) => (
                        <Cell key={item.name} fill={palette[index]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                <div className="donut-center">
                  <strong>{usingDemoBags ? "—" : bagCount.toLocaleString()}</strong>
                  <span>Total Bags</span>
                </div>
              </div>

              <div className="legend">
                {pie.map((item, index) => (
                  <div key={item.name}>
                    <i style={{ background: palette[index] }} />
                    <span>{item.name}</span>
                    <b>{item.value}%</b>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* ================= BOTTOM CARDS ================= */}
      <div className="bottom-grid">
        <Mini
          label="Staff On-Duty"
          icon={UserRound}
          value={activeStaff}
          sub={`of ${data.s.length} staff`}
          pct={pct(activeStaff, data.s.length)}
        />

        <Mini
          label="Active Visitors"
          icon={Users}
          value={activeVisitors}
          sub={`of ${data.v.length} passes`}
          pct={pct(activeVisitors, data.v.length)}
        />

        <Mini
          label="Transport Services"
          icon={Bus}
          value={inTransit}
          sub="cabs & shuttles in transit"
          pct={transportPct}
        />

        {/* JOURNEY CARD */}
        <div className="journey-card">
          <div className="journey-art">
            <div className="cloud c1" />
            <div className="cloud c2" />
            <div className="tower" />
            <div className="plane-mini">
              <Plane size={24} />
            </div>
          </div>

          <div className="journey-copy">
            Efficient Operations.
            <br />
            <strong>Happier Journeys.</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Mini({ label, icon: Icon, value, sub, pct }) {
  return (
    <div className="mini-card card">
      <div className="mini-head">
        <Icon size={24} />
        <strong>{label}</strong>
      </div>

      <div className="mini-number">
        <b>{value}</b>
        <span>{sub}</span>
      </div>

      <div className="progress-row">
        <div className="progress">
          <span style={{ width: `${pct}%` }} />
        </div>
        <small>{pct}%</small>
      </div>
    </div>
  );
}