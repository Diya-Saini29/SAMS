import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, History, RefreshCw, AlertTriangle, Activity, Bell, Eye, ListPlus, UserCheck, CheckCircle2, PencilLine, ShieldCheck, Flag, ClipboardCheck, Siren } from 'lucide-react';
import { incidentsApi } from '../lib/api';
import { DEPARTMENT_LABELS } from '../lib/roles';
import { INCIDENT_STATUS_CLASS } from './Incidents';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

// One look per entry type — acknowledgement, task completion and resolution look different (SRS FR-7.4)
const KIND = {
  report: { label: 'Reported', icon: AlertTriangle, tone: 'danger' },
  event: { label: 'Event', icon: Activity, tone: 'warn' },
  change: { label: 'Change', icon: PencilLine, tone: 'gray' },
  notification: { label: 'Notified', icon: Bell, tone: 'blue' },
  acknowledgement: { label: 'Acknowledged', icon: Eye, tone: 'gray' },
  task: { label: 'Task created', icon: ListPlus, tone: 'blue' },
  task_update: { label: 'Task update', icon: UserCheck, tone: 'orange' },
  task_completed: { label: 'Task completed', icon: CheckCircle2, tone: 'green' },
  approval_request: { label: 'Approval requested', icon: ClipboardCheck, tone: 'purple' },
  decision: { label: 'Decision', icon: ShieldCheck, tone: 'purple' },
  escalation: { label: 'Escalation', icon: Siren, tone: 'danger' },
  resolution: { label: 'Incident resolved', icon: Flag, tone: 'green' },
};

// Full history of one incident, built from saved records (SRS FR-7.1, FR-7.5)
export default function IncidentTimeline() {
  const { key } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await incidentsApi.timeline(key);
      setData(r.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load this timeline.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const inc = data?.incident;
  const issue = data?.issue;

  return (
    <div className="fade-in">
      <Link to="/incidents" className="back-link"><ArrowLeft size={16} />All incidents</Link>

      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><History size={24} /></div>
          <div>
            <h1>{inc ? inc.title : 'Incident timeline'}</h1>
            {inc && <p>Started {when(inc.startedAt)} · {inc.departments.map((d) => DEPARTMENT_LABELS[d] || d).join(', ')}</p>}
          </div>
        </div>
        <div className="resource-actions">
          {inc && <span className={`status ${INCIDENT_STATUS_CLASS[inc.status] || 'status-gray'}`}>{inc.status}</span>}
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {loading && !data && <p className="empty-note">Loading…</p>}

      {inc && (
        <div className="incident-facts card">
          {issue && issue.kind === 'MaintenanceIssue' && (
            <>
              <div><small>Equipment</small><b>{issue.equipment}</b></div>
              <div><small>Gate</small><b>{issue.gate || '—'}</b></div>
              <div><small>Severity</small><b>{issue.severity}</b></div>
              <div><small>Reported by</small><b>{issue.reportedBy?.name || '—'}</b></div>
            </>
          )}
          {issue && issue.kind !== 'MaintenanceIssue' && (
            <>
              <div><small>Flight</small><b>{issue.flight?.flightNumber || '—'}</b></div>
              <div><small>Bag</small><b>{issue.luggage?.luggageTag || '—'}</b></div>
              <div><small>Severity</small><b>{issue.severity}</b></div>
              <div><small>Reported by</small><b>{issue.reportedBy?.name || '—'}</b></div>
            </>
          )}
          <div><small>Tasks done</small><b>{inc.totalTasks ? `${inc.totalTasks - inc.openTasks}/${inc.totalTasks}` : '—'}</b></div>
          <div><small>Unseen staff alerts</small><b>{inc.unacknowledged}</b></div>
          {issue && <div className="span-all"><small>What happened</small><span>{issue.kind === 'MaintenanceIssue' ? `${issue.location} — ` : ''}{issue.description}</span>{issue.resolution && <span className="cell-sub">✓ {issue.resolution}</span>}</div>}
        </div>
      )}

      {data && (
        <div className="card timeline-card">
          <ol className="timeline">
            {data.items.map((it, idx) => {
              const k = KIND[it.kind] || KIND.event;
              const Icon = k.icon;
              return (
                <li key={idx} className={`tl-item tl-${k.tone}`}>
                  <span className="tl-dot"><Icon size={15} /></span>
                  <div className="tl-body">
                    <div className="tl-head">
                      <span className="tl-kind">{k.label}</span>
                      <time>{when(it.at)}</time>
                    </div>
                    <b>{it.title}</b>
                    {it.detail && <span className="tl-detail">{it.detail}</span>}
                    {(it.actor || it.department) && (
                      <small>{[it.actor && `by ${it.actor}`, it.department].filter(Boolean).join(' · ')}</small>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}