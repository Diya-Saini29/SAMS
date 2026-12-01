import { useEffect, useState } from "react";
import { HeartHandshake, MessageCircleQuestion, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SectionCard from "../../components/SectionCard";
import DeptInbox from "../../components/DeptInbox";
import { enquiriesApi, passengerUpdatesApi } from "../../lib/api";
import { hhmm, Badge, WorkspaceHeader, KpiGrid, DataTable, AttentionList } from "./shared";

// Passenger Services workspace: enquiries to answer + disrupted flights with passengers on them
export default function PassengerServicesDashboard() {
  const navigate = useNavigate();
  const [enquiries, setEnquiries] = useState([]);
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [e, f] = await Promise.allSettled([enquiriesApi.list({ status: "Open" }), passengerUpdatesApi.flights()]);
    setEnquiries(e.status === "fulfilled" ? e.value.data.data || [] : []);
    setFlights(f.status === "fulfilled" ? f.value.data.data || [] : []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const withPax = flights.filter((f) => f.passengers > 0);
  const disrupted = withPax
    .filter((f) => ["Delayed", "Cancelled"].includes(f.status))
    .map((f) => ({
      key: f._id,
      tone: f.status === "Cancelled" ? "danger" : "warn",
      title: `${f.flightNumber} ${f.status.toLowerCase()} — ${f.passengers} passenger${f.passengers > 1 ? "s" : ""}`,
      text: `${f.origin} → ${f.destination}, ${hhmm(f.departureTime)}. Send them an update.`,
    }));

  return (
    <div className="fade-in">
      <WorkspaceHeader icon={HeartHandshake} title="Passenger Services" onRefresh={load} />

      <KpiGrid
        items={[
          { label: "Open enquiries", value: loading ? "…" : enquiries.length, tone: enquiries.length ? "warn" : "" },
          { label: "Passenger journeys", value: withPax.reduce((n, f) => n + f.passengers, 0) },
          { label: "Disrupted flights", value: disrupted.length, tone: disrupted.length ? "danger" : "ok" },
          { label: "Flights with passengers", value: withPax.length },
        ]}
      />

      <DeptInbox />

      <div className="ws-grid">
        <SectionCard
          title="Enquiries waiting"
          icon={MessageCircleQuestion}
          action={<button className="view-all" type="button" onClick={() => navigate("/enquiries")}>Answer enquiries</button>}
        >
          <DataTable
            rows={enquiries}
            empty={loading ? "Loading…" : "No open enquiries."}
            columns={[
              { label: "Sent", render: (q) => hhmm(q.createdAt) },
              { label: "Passenger", render: (q) => q.passenger?.name || "—" },
              { label: "Subject", render: (q) => <b>{q.subject}</b> },
              { label: "Flight", render: (q) => q.flight?.flightNumber || "—" },
              { label: "Flight status", render: (q) => (q.flight ? <Badge value={q.flight.status} /> : "—") },
            ]}
          />
        </SectionCard>

        <div className="side-col">
          <SectionCard
            title="Passengers affected"
            icon={AlertTriangle}
            action={<button className="view-all" type="button" onClick={() => navigate("/passenger-updates")}>Send update</button>}
          >
            <AttentionList items={disrupted} empty="No delayed or cancelled flights with passengers." />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}