import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, ClipboardCheck, ListChecks, BellRing, RefreshCw } from 'lucide-react';
import { overviewApi } from '../lib/api';
import { timelinePath } from '../pages/Incidents';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Central Administration overview (SRS FR-9.3): every number comes from the database (FR-9.5)
export default function AdminOverview() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    overviewApi
      .get()
      .then((r) => setData(r.data.data))
      .catch((e) => setError(e.response?.data?.message || 'Could not load the overview.'));
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000); // refresh once a minute
    return () => clearInterval(timer);
  }, []);

  if (error) return <div className="error-box">{error}</div>;
  if (!data) return <div className="overview-card card"><p className="empty-note">Loading operations overview…</p></div>;

  const { incidents, approvals, tasks, alerts } = data;
  const tiles = [
    { icon: History, label: 'Open incidents', value: incidents.open, note: `${incidents.total} in total`, to: '/incidents', warn: incidents.open > 0 },
    { icon: ClipboardCheck, label: 'Pending approvals', value: approvals.pending, note: `${approvals.overdue} overdue · ${approvals.urgentToReview} urgent to review`, to: '/approvals', warn: approvals.overdue > 0 || approvals.urgentToReview > 0 },
    { icon: ListChecks, label: 'Overdue tasks', value: tasks.overdue, note: `${tasks.open} open · ${tasks.escalatedToAdmin} escalated to you`, to: '/tasks', warn: tasks.overdue > 0 },
    { icon: BellRing, label: 'Alerts acknowledged', value: `${alerts.ackRate}%`, note: `${alerts.unacknowledged} of ${alerts.total} staff alerts not yet seen`, to: '/incidents', warn: alerts.unacknowledged > 0 },
  ];

  return (
    <div className="overview-card card">
      <div className="overview-head">
        <div>
          <h2>Operations overview</h2>
          <small>Live from the database · updated {when(data.generatedAt)}</small>
        </div>
        <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={16} /></button>
      </div>

      <div className="overview-tiles">
        {tiles.map(({ icon: Icon, label, value, note, to, warn }) => (
          <button key={label} type="button" className={`overview-tile ${warn ? 'warn' : ''}`} onClick={() => navigate(to)}>
            <span className="overview-label"><Icon size={18} />{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </button>
        ))}
      </div>

      <div className="overview-lists">
        <div>
          <h3>Open tasks by department</h3>
          {tasks.byDepartment.length === 0 ? (
            <p className="empty-note">No open tasks.</p>
          ) : (
            <table className="overview-table">
              <thead><tr><th>Department</th><th>Open</th><th>Overdue</th></tr></thead>
              <tbody>
                {tasks.byDepartment.map((d) => (
                  <tr key={d.code}><td>{d.name}</td><td>{d.open}</td><td className={d.overdue ? 'overdue-cell' : ''}>{d.overdue}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div>
          <h3>Latest open incidents</h3>
          {incidents.latest.length === 0 ? (
            <p className="empty-note">No open incidents.</p>
          ) : (
            <ul className="overview-incidents">
              {incidents.latest.map((i) => (
                <li key={i.key} onClick={() => navigate(timelinePath(i.key))}>
                  <b>{i.title}</b>
                  <small>{i.latest} · {when(i.updatedAt)}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}