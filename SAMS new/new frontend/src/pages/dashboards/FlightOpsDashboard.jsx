import { Plane, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SectionCard from "../../components/SectionCard";
import DeptInbox from "../../components/DeptInbox";
import { useOpsData, isToday, hhmm, refId, byTime, Badge, WorkspaceHeader, KpiGrid, DataTable, AttentionList } from "./shared";

// Flight Operations workspace: today's flights + what other departments report about them
export default function FlightOpsDashboard() {
  const navigate = useNavigate();
  const { flights, luggage, transport, loading, reload } = useOpsData();

  const today = flights.filter((f) => isToday(f.departureTime)).sort(byTime("departureTime"));
  const count = (s) => today.filter((f) => f.status === s).length;

  const bagsFor = (id) => luggage.filter((b) => String(refId(b.flight)) === String(id));
  const ridesFor = (id) => transport.filter((t) => String(refId(t.flight)) === String(id));

  const attention = [
    ...flights
      .filter((f) => f.status === "Delayed")
      .map((f) => ({ key: `d${f._id}`, tone: "warn", title: `${f.flightNumber} delayed`, text: `${f.origin} → ${f.destination}, departs ${hhmm(f.departureTime)}` })),
    ...flights
      .map((f) => ({ f, lost: bagsFor(f._id).filter((b) => b.status === "lost").length }))
      .filter((x) => x.lost)
      .map(({ f, lost }) => ({ key: `l${f._id}`, tone: "danger", title: `${f.flightNumber}: ${lost} bag(s) lost`, text: "Reported by Baggage Handling — assess flight impact" })),
  ];

  return (
    <div className="fade-in">
      <WorkspaceHeader icon={Plane} title="Flight Operations" onRefresh={reload} />

      <KpiGrid
        items={[
          { label: "Flights today", value: loading ? "…" : today.length, hint: `${flights.length} in schedule` },
          { label: "Delayed", value: count("Delayed"), tone: "warn" },
          { label: "Boarding", value: count("Boarding"), tone: "ok" },
          { label: "Cancelled", value: count("Cancelled"), tone: "danger" },
        ]}
      />

      <DeptInbox />

      <div className="ws-grid">
        <SectionCard
          title="Today's flights"
          icon={Plane}
          action={<button className="view-all" type="button" onClick={() => navigate("/flights")}>Manage flights</button>}
        >
          <DataTable
            rows={today}
            empty={loading ? "Loading…" : "No flights scheduled today."}
            columns={[
              { label: "Flight", render: (f) => <b>{f.flightNumber}</b> },
              { label: "Route", render: (f) => `${f.origin} → ${f.destination}` },
              { label: "Gate", render: (f) => f.gate || "—" },
              { label: "Departs", render: (f) => hhmm(f.departureTime) },
              { label: "Status", render: (f) => <Badge value={f.status} /> },
              { label: "Bags", render: (f) => bagsFor(f._id).length },
              { label: "Lost", render: (f) => { const n = bagsFor(f._id).filter((b) => b.status === "lost").length; return n ? <b className="text-danger">{n}</b> : 0; } },
              { label: "Transport", render: (f) => ridesFor(f._id).length },
            ]}
          />
        </SectionCard>

        <SectionCard title="Needs attention" icon={AlertTriangle}>
          <AttentionList items={attention} />
        </SectionCard>
      </div>
    </div>
  );
}