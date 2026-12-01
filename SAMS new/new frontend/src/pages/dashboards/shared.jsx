import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { flightsApi, luggageApi, transportApi } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { userRoleText } from "../../lib/roles";

// Loads flights, luggage and transport the user is allowed to see.
// A 403 for one module just gives an empty list for that module.
export function useOpsData() {
  const { can } = useAuth();
  const [data, setData] = useState({ flights: [], luggage: [], transport: [] });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const skip = Promise.resolve({ data: { data: [] } });
    const results = await Promise.allSettled([
      can("flights") ? flightsApi.list() : skip,
      can("luggage") ? luggageApi.list() : skip,
      can("transportation") ? transportApi.list() : skip,
    ]);
    const get = (i) => (results[i].status === "fulfilled" ? results[i].value.data.data || [] : []);
    setData({ flights: get(0), luggage: get(1), transport: get(2) });
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  return { ...data, loading, reload: load };
}

// ---------- helpers ----------
export const isToday = (value) => {
  const d = new Date(value);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};

export const hhmm = (value) =>
  value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "—";

export const refId = (ref) => (ref && typeof ref === "object" ? ref._id : ref);

export const byTime = (key) => (a, b) => new Date(a[key]) - new Date(b[key]);

const FLIGHT_STATUS = {
  Scheduled: "status-blue",
  Boarding: "status-green",
  Delayed: "status-orange",
  Departed: "status-gray",
  Arrived: "status-green",
  Cancelled: "status-red",
};
const TRANSPORT_STATUS = {
  Scheduled: "status-blue",
  "In Transit": "status-green",
  Completed: "status-gray",
  Cancelled: "status-red",
};
const LUGGAGE_STATUS = {
  "checked-in": "status-blue",
  "in-transit": "status-blue",
  arrived: "status-green",
  claimed: "status-gray",
  lost: "status-red",
};

export const Badge = ({ value, kind = "flight" }) => {
  const map = kind === "transport" ? TRANSPORT_STATUS : kind === "luggage" ? LUGGAGE_STATUS : FLIGHT_STATUS;
  return <span className={`status ${map[value] || "status-gray"}`}>{value || "—"}</span>;
};

// ---------- layout pieces ----------
export function WorkspaceHeader({ icon: Icon, title, subtitle, onRefresh }) {
  const { user } = useAuth();
  const firstName = (user?.name || "there").split(" ")[0];
  return (
    <div className="workspace-head">
      <div className="resource-title">
        <div className="resource-icon">
          <Icon size={26} />
        </div>
        <div>
          <h1>{title}</h1>
          <p>
            Hi {firstName} · {subtitle || userRoleText(user)}
          </p>
        </div>
      </div>
      {onRefresh && (
        <button type="button" className="icon-button" onClick={onRefresh} title="Refresh">
          <RefreshCw size={18} />
        </button>
      )}
    </div>
  );
}

export function KpiGrid({ items }) {
  return (
    <div className="kpi-grid">
      {items.map(({ label, value, tone = "", hint }) => (
        <div key={label} className={`kpi-card ${tone}`}>
          <span>{label}</span>
          <strong>{value}</strong>
          {hint && <small>{hint}</small>}
        </div>
      ))}
    </div>
  );
}

// Simple table used by all workspaces
export function DataTable({ columns, rows, empty = "Nothing to show.", rowKey = (r) => r._id }) {
  return (
    <div className="table-scroll">
      <table className="flight-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="empty">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c) => (
                  <td key={c.label}>{c.render(r)}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// "Needs attention" list
export function AttentionList({ items, empty = "All clear — nothing needs attention." }) {
  if (!items.length) return <p className="empty-note">{empty}</p>;
  return (
    <ul className="attention-list">
      {items.map((i) => (
        <li key={i.key} className={i.tone || ""}>
          <b>{i.title}</b>
          <span>{i.text}</span>
        </li>
      ))}
    </ul>
  );
}