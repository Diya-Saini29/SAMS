import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plane, BriefcaseBusiness, Bell } from "lucide-react";
import SectionCard from "../../components/SectionCard";
import { journeysApi } from "../../lib/api";
import { useOpsData, isToday, hhmm, byTime, Badge, WorkspaceHeader, DataTable, AttentionList } from "./shared";

// Passenger home: alerts for MY journeys, my bags, today's flight board
export default function PassengerDashboard() {
  const { flights, luggage, loading, reload } = useOpsData();
  const [journeys, setJourneys] = useState([]);

  const loadJourneys = () =>
    journeysApi
      .list()
      .then((r) => setJourneys(r.data.data || []))
      .catch(() => setJourneys([]));

  useEffect(() => {
    loadJourneys();
  }, []);

  const board = flights.filter((f) => isToday(f.departureTime)).sort(byTime("departureTime"));

  // Personal alerts come only from the passenger's own journeys (SRS FR-4.3)
  const alerts = journeys.flatMap((j) =>
    j.alerts.map((a, i) => ({
      key: `${j._id}-${i}`,
      tone: a.level === "info" ? "" : a.level,
      title: j.title || "My journey",
      text: a.message,
    }))
  );

  return (
    <div className="fade-in">
      <WorkspaceHeader
        icon={Plane}
        title="My Travel"
        subtitle="Passenger"
        onRefresh={() => {
          reload();
          loadJourneys();
        }}
      />

      <div className="ws-grid">
        <SectionCard title="Today's flight board" icon={Plane}>
          <DataTable
            rows={board}
            empty={loading ? "Loading…" : "No flights today."}
            columns={[
              { label: "Flight", render: (f) => <b>{f.flightNumber}</b> },
              { label: "Airline", render: (f) => f.airline },
              { label: "Route", render: (f) => `${f.origin} → ${f.destination}` },
              { label: "Gate", render: (f) => f.gate || "—" },
              { label: "Departs", render: (f) => hhmm(f.departureTime) },
              { label: "Status", render: (f) => <Badge value={f.status} /> },
            ]}
          />
        </SectionCard>

        <div className="side-col">
          <SectionCard
            title="My alerts"
            icon={Bell}
            action={<Link className="view-all" to="/journeys">My journeys</Link>}
          >
            <AttentionList
              items={alerts}
              empty={journeys.length ? "Your journeys are on track." : "Add a journey to get alerts about your flights."}
            />
          </SectionCard>

          <SectionCard title="My bags" icon={BriefcaseBusiness}>
            <DataTable
              rows={luggage}
              empty={loading ? "Loading…" : "No bags linked to your account."}
              columns={[
                { label: "Tag", render: (b) => <b>{b.luggageTag}</b> },
                { label: "Flight", render: (b) => b.flight?.flightNumber || "—" },
                { label: "Status", render: (b) => <Badge kind="luggage" value={b.status} /> },
              ]}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}