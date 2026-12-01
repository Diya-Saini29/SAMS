import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScrollText, RefreshCw, Search } from 'lucide-react';
import { auditLogsApi } from '../lib/api';
import { roleLabel } from '../lib/roles';
import { timelinePath } from './Incidents';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const nice = (action) => action.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const fmt = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  return String(v);
};
const INCIDENT_KEY = /^(BaggageIssue|Flight|Transportation):[a-f0-9]{24}$/i;

// Read-only audit trail for Central / Super Admin (SRS FR-7.2, FR-7.3)
export default function AuditLogs() {
  const [rows, setRows] = useState([]);
  const [action, setAction] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await auditLogsApi.list({ action: action || undefined, limit: 300 });
      setRows(r.data.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load audit logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [action]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remember every action we've seen so the filter keeps its options
  const [actions, setActions] = useState([]);
  useEffect(() => {
    setActions((old) => [...new Set([...old, ...rows.map((r) => r.action)])].sort());
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => JSON.stringify([r.actorName, r.action, r.entityType, r.note, r.before, r.after]).toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><ScrollText size={24} /></div>
          <div>
            <h1>Audit Log</h1>
            <p>Every important change: who, what, when, before → after. Entries cannot be edited or deleted.</p>
          </div>
        </div>
        <div className="resource-actions">
          <select className="cell-select" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{nice(a)}</option>)}
          </select>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      <div className="toolbar card">
        <div className="search-wrap"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, action, values…" /></div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Record</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="empty">Loading…</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan="5" className="empty">No audit entries.</td></tr>
              ) : (
                shown.map((r) => (
                  <tr key={r._id}>
                    <td>{when(r.createdAt)}</td>
                    <td><b>{r.actorName}</b><div className="cell-sub">{roleLabel(r.actorRole)}</div></td>
                    <td>{nice(r.action)}</td>
                    <td>
                      {r.entityType}
                      {INCIDENT_KEY.test(r.correlationId || '') && r.entityType !== 'User' && (
                        <div className="cell-sub"><Link to={timelinePath(r.correlationId)}>Open timeline</Link></div>
                      )}
                    </td>
                    <td><ChangeList before={r.before} after={r.after} note={r.note} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ChangeList({ before, after, note }) {
  const keys = Object.keys(after || before || {});
  return (
    <div className="audit-change">
      {keys.map((k) => (
        <div key={k}>
          <span className="audit-field">{k}</span>
          {before && <s>{fmt(before[k])}</s>}
          {before && after && ' → '}
          {after && <b>{fmt(after[k])}</b>}
        </div>
      ))}
      {note && <div className="cell-sub">{note}</div>}
      {!keys.length && !note && '—'}
    </div>
  );
}