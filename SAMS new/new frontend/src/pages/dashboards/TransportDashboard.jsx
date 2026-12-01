import { Bus, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SectionCard from "../../components/SectionCard";
import DeptInbox from "../../components/DeptInbox";
import { useOpsData, isToday, hhmm, refId, byTime, Badge, WorkspaceHeader, KpiGrid, DataTable, AttentionList } from "./shared";

// Ground Transport workspace: upcoming services + flight changes that affect pick-ups
export default function TransportDashboard() {
  const navigate = useNavigate();
  const { flights, transport, loading, reload } = useOpsData();

  // transport.flight only has basic fields, so look up live flight status from the flights list
  const flightOf = (t) => flights.find((f) => String(f._id) === String(refId(t.flight))) || t.flight || {};

  const count = (s) => transport.filter((t) => t.status === s).length;
  const upcoming = transport
    .filter((t) => t.status === "Scheduled" || t.status === "In Transit")
    .sort(byTime("scheduledTime"));

  const affected = upcoming
    .map((t) => ({ t, f: flightOf(t) }))
    .filter(({ f }) => ["Delayed", "Cancelled"].includes(f.status))
    .map(({ t, f }) => ({
      key: t._id,
      tone: f.status === "Cancelled" ? "danger" : "warn",
      title: `${t.vehicleNumber} → ${f.flightNumber} ${f.status.toLowerCase()}`,
      text: `Pick-up ${hhmm(t.scheduledTime)} · ${t.route} — adjust the service`,
    }));

  return (
    <div className="fade-in">
      <WorkspaceHeader icon={Bus} title="Ground Transport" onRefresh={reload} />

      <KpiGrid
        items={[
          { label: "Scheduled", value: loading ? "…" : count("Scheduled") },
          { label: "In transit", value: count("In Transit"), tone: "ok" },
          { label: "Completed today", value: transport.filter((t) => t.status === "Completed" && isToday(t.scheduledTime)).length },
          { label: "Cancelled", value: count("Cancelled"), tone: "danger" },
        ]}
      />

      <DeptInbox />

      <div className="ws-grid">
        <SectionCard
          title="Upcoming services"
          icon={Bus}
          action={<button className="view-all" type="button" onClick={() => navigate("/transportation")}>Manage transport</button>}
        >
          <DataTable
            rows={upcoming}
            empty={loading ? "Loading…" : "No upcoming services."}
            columns={[
              { label: "Time", render: (t) => hhmm(t.scheduledTime) },
              { label: "Vehicle", render: (t) => <b>{t.vehicleNumber}</b> },
              { label: "Type", render: (t) => t.vehicleType },
              { label: "Driver", render: (t) => t.driverName },
              { label: "Route", render: (t) => t.route },
              { label: "Flight", render: (t) => flightOf(t).flightNumber || "—" },
              { label: "Flight status", render: (t) => <Badge value={flightOf(t).status} /> },
              { label: "Service", render: (t) => <Badge kind="transport" value={t.status} /> },
            ]}
          />
        </SectionCard>

        <SectionCard title="Flight changes affecting you" icon={AlertTriangle}>
          <AttentionList items={affected} empty="No delayed or cancelled flights on your services." />
        </SectionCard>
      </div>
    </div>
  );
}