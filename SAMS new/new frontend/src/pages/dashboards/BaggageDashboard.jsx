import { BriefcaseBusiness, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SectionCard from "../../components/SectionCard";
import DeptInbox from "../../components/DeptInbox";
import { useOpsData, isToday, hhmm, refId, byTime, Badge, WorkspaceHeader, KpiGrid, DataTable, AttentionList } from "./shared";

const pending = (s) => s === "checked-in" || s === "in-transit";

// Baggage Handling workspace: bags per flight + lost bags + flight changes that affect baggage
export default function BaggageDashboard() {
  const navigate = useNavigate();
  const { flights, luggage, loading, reload } = useOpsData();

  const count = (s) => luggage.filter((b) => b.status === s).length;
  const bagsFor = (id) => luggage.filter((b) => String(refId(b.flight)) === String(id));

  const todayFlights = flights.filter((f) => isToday(f.departureTime)).sort(byTime("departureTime"));
  const lostBags = luggage.filter((b) => b.status === "lost");

  // Flight changes that matter for bags still in the system
  const attention = flights
    .filter((f) => ["Delayed", "Cancelled"].includes(f.status))
    .map((f) => ({ f, open: bagsFor(f._id).filter((b) => pending(b.status)).length }))
    .filter((x) => x.open)
    .map(({ f, open }) => ({
      key: f._id,
      tone: f.status === "Cancelled" ? "danger" : "warn",
      title: `${f.flightNumber} ${f.status.toLowerCase()}`,
      text: `${open} bag(s) still checked-in / in transit`,
    }));

  return (
    <div className="fade-in">
      <WorkspaceHeader icon={BriefcaseBusiness} title="Baggage Handling" onRefresh={reload} />

      <KpiGrid
        items={[
          { label: "Total bags", value: loading ? "…" : luggage.length },
          { label: "Checked in", value: count("checked-in") },
          { label: "In transit", value: count("in-transit"), tone: "ok" },
          { label: "Lost", value: count("lost"), tone: "danger" },
        ]}
      />

      <DeptInbox />

      <div className="ws-grid">
        <SectionCard
          title="Today's flights — baggage"
          icon={BriefcaseBusiness}
          action={<button className="view-all" type="button" onClick={() => navigate("/luggage")}>Manage luggage</button>}
        >
          <DataTable
            rows={todayFlights}
            empty={loading ? "Loading…" : "No flights today."}
            columns={[
              { label: "Flight", render: (f) => <b>{f.flightNumber}</b> },
              { label: "Route", render: (f) => `${f.origin} → ${f.destination}` },
              { label: "Departs", render: (f) => hhmm(f.departureTime) },
              { label: "Flight status", render: (f) => <Badge value={f.status} /> },
              { label: "Bags", render: (f) => bagsFor(f._id).length },
              { label: "Pending", render: (f) => bagsFor(f._id).filter((b) => pending(b.status)).length },
              { label: "Lost", render: (f) => { const n = bagsFor(f._id).filter((b) => b.status === "lost").length; return n ? <b className="text-danger">{n}</b> : 0; } },
            ]}
          />
        </SectionCard>

        <div className="side-col">
          <SectionCard title="Lost bags" icon={AlertTriangle}>
            <AttentionList
              empty="No lost bags."
              items={lostBags.map((b) => ({
                key: b._id,
                tone: "danger",
                title: `${b.luggageTag} · ${b.flight?.flightNumber || "—"}`,
                text: `${b.passengerName || "Passenger"} · last seen: ${b.location || "unknown"}`,
              }))}
            />
          </SectionCard>

          <SectionCard title="Flight changes" icon={AlertTriangle}>
            <AttentionList items={attention} empty="No delays affecting bags." />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}