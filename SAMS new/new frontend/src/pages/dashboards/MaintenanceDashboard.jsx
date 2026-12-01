import { useEffect, useState } from "react";
import { Wrench, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SectionCard from "../../components/SectionCard";
import DeptInbox from "../../components/DeptInbox";
import { maintenanceIssuesApi } from "../../lib/api";
import { useOpsData, isToday, hhmm, WorkspaceHeader, KpiGrid, DataTable, AttentionList } from "./shared";

const SEVERITY_CLASS = { Low: "status-gray", Medium: "status-blue", High: "status-orange", Critical: "status-red" };
const STATUS_CLASS = { Open: "status-blue", "In Repair": "status-orange", Resolved: "status-green" };

// Maintenance workspace: open equipment issues + gates that have flights waiting on them
export default function MaintenanceDashboard() {
  const navigate = useNavigate();
  const { flights, reload } = useOpsData();
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const r = await maintenanceIssuesApi.list();
      setIssues(r.data.data || []);
    } catch {
      setIssues([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const open = issues.filter((i) => i.status !== "Resolved");
  const gateIssues = open.filter((i) => i.gate);

  // Flights still due to leave from a gate that has an open issue
  const blocked = gateIssues.flatMap((i) =>
    flights
      .filter((f) => f.gate === i.gate && !["Departed", "Arrived", "Cancelled"].includes(f.status))
      .map((f) => ({
        key: `${i._id}-${f._id}`,
        tone: ["High", "Critical"].includes(i.severity) ? "danger" : "warn",
        title: `Gate ${i.gate}: ${f.flightNumber} at ${hhmm(f.departureTime)}`,
        text: `${i.equipment} — ${i.status.toLowerCase()}. Flight Ops may reassign the gate.`,
      }))
  );

  return (
    <div className="fade-in">
      <WorkspaceHeader icon={Wrench} title="Maintenance" onRefresh={() => { reload(); load(); }} />

      <KpiGrid
        items={[
          { label: "Open issues", value: loading ? "…" : open.filter((i) => i.status === "Open").length },
          { label: "In repair", value: open.filter((i) => i.status === "In Repair").length, tone: "warn" },
          { label: "Gates affected", value: new Set(gateIssues.map((i) => i.gate)).size, tone: gateIssues.length ? "danger" : "" },
          { label: "Fixed today", value: issues.filter((i) => i.status === "Resolved" && isToday(i.resolvedAt)).length, tone: "ok" },
        ]}
      />

      <DeptInbox />

      <div className="ws-grid">
        <SectionCard
          title="Open issues"
          icon={Wrench}
          action={<button className="view-all" type="button" onClick={() => navigate("/maintenance")}>Manage issues</button>}
        >
          <DataTable
            rows={open}
            empty={loading ? "Loading…" : "No open maintenance issues."}
            columns={[
              { label: "Equipment", render: (i) => <b>{i.equipment}</b> },
              { label: "Location", render: (i) => i.location },
              { label: "Gate", render: (i) => i.gate || "—" },
              { label: "Severity", render: (i) => <span className={`status ${SEVERITY_CLASS[i.severity]}`}>{i.severity}</span> },
              { label: "Status", render: (i) => <span className={`status ${STATUS_CLASS[i.status]}`}>{i.status}</span> },
              { label: "Reported", render: (i) => hhmm(i.createdAt) },
            ]}
          />
        </SectionCard>

        <SectionCard title="Flights at affected gates" icon={AlertTriangle}>
          <AttentionList items={blocked} empty="No flights waiting on a broken gate." />
        </SectionCard>
      </div>
    </div>
  );
}