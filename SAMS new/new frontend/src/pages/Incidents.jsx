import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, RefreshCw } from 'lucide-react';
import { incidentsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENT_LABELS } from '../lib/roles';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const INCIDENT_STATUS_CLASS = { Open: 'status-blue', Investigating: 'status-orange', 'In Repair': 'status-orange', Resolved: 'status-green', Closed: 'status-green' };
const SEVERITY_CLASS = { Low: 'status-gray', Medium: 'status-blue', High: 'status-orange', Critical: 'status-red' };
export const timelinePath = (key) => `/incidents/${encodeURIComponent(key)}`;

// Incidents = events grouped by what they are about (SRS F7). Click one to open its timeline.
export default function Incidents() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const r = await incidentsApi.list(onlyOpen ? { status: 'open' } : {});
      setRows(r.data.data || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [onlyOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><History size={24} /></div>
          <div>
            <h1>Incidents</h1>
            <p>{user?.department ? `Incidents involving ${DEPARTMENT_LABELS[user.department]}` : 'All departments'} · open one to see its full timeline</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className={onlyOpen ? 'primary-button' : 'secondary-button'} onClick={() => setOnlyOpen(!onlyOpen)}>
            {onlyOpen ? 'Open only' : 'Showing all'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Incident</th>
                <th>Departments</th>
                <th>Tasks</th>
                <th>Unseen alerts</th>
                <th>Last update</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="empty">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan="6" className="empty">No incidents.</td></tr>
              ) : (
                rows.map((i) => (
                  <tr key={i.key} className="clickable-row" onClick={() => navigate(timelinePath(i.key))}>
                    <td>
                      <b>{i.title}</b>
                      {i.severity && <span className={`status ${SEVERITY_CLASS[i.severity]} inline-status`}>{i.severity}</span>}
                      <div className="cell-sub">{i.latest} · {i.eventCount} event{i.eventCount > 1 ? 's' : ''}</div>
                    </td>
                    <td>{i.departments.map((d) => DEPARTMENT_LABELS[d] || d).join(', ') || '—'}</td>
                    <td>{i.totalTasks ? `${i.totalTasks - i.openTasks}/${i.totalTasks} done` : '—'}</td>
                    <td>{i.unacknowledged || '—'}</td>
                    <td>{when(i.updatedAt)}</td>
                    <td><span className={`status ${INCIDENT_STATUS_CLASS[i.status] || 'status-gray'}`}>{i.status}</span></td>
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