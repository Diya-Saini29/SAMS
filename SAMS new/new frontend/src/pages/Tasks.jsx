import { useEffect, useMemo, useState } from 'react';
import { ListChecks, RefreshCw, X } from 'lucide-react';
import { actionItemsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENT_LABELS } from '../lib/roles';

const when = (v) => (v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const STATUS_CLASS = { Open: 'status-blue', 'In Progress': 'status-orange', Resolved: 'status-green' };
const PRIORITY_CLASS = { High: 'status-red', Medium: 'status-orange', Low: 'status-gray' };
const isOverdue = (t) => t.status !== 'Resolved' && t.dueAt && new Date(t.dueAt) < new Date();
// Escalation level set by the server's overdue check (SRS F8)
const ESCALATION_TEXT = { 1: 'Supervisor alerted', 2: 'Escalated to Central Admin' };

// Department action items (SRS FR-5.6, FR-5.8). Supervisors can assign.
export default function Tasks() {
  const { user, can } = useAuth();
  const canWork = can('actionItems', 'update');
  const isSupervisor = user?.role === 'department_supervisor';

  const [rows, setRows] = useState([]);
  const [team, setTeam] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await actionItemsApi.list(showAll ? {} : { status: 'open' });
      setRows(r.data.data || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [showAll]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isSupervisor) actionItemsApi.team().then((r) => setTeam(r.data.data || [])).catch(() => {});
  }, [isSupervisor]);

  const update = async (t, data) => {
    try {
      await actionItemsApi.update(t._id, data);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Update failed');
    }
  };

  const sorted = useMemo(
    () => [...rows].sort((a, b) => (isOverdue(b) - isOverdue(a)) || new Date(a.dueAt) - new Date(b.dueAt)),
    [rows]
  );

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><ListChecks size={24} /></div>
          <div>
            <h1>Tasks</h1>
            <p>{user?.department ? `${DEPARTMENT_LABELS[user.department]} follow-up work` : 'All departments (read only)'}</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className={showAll ? 'primary-button' : 'secondary-button'} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Showing all' : 'Show resolved too'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Task</th>
                {!user?.department && <th>Department</th>}
                <th>Priority</th>
                <th>Due</th>
                <th>Status</th>
                <th>Assignee</th>
                {canWork && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="empty">Loading…</td></tr>
              ) : sorted.length === 0 ? (
                <tr><td colSpan="7" className="empty">No tasks.</td></tr>
              ) : (
                sorted.map((t) => (
                  <tr key={t._id} className={isOverdue(t) ? 'row-overdue' : ''}>
                    <td>
                      <b>{t.title}</b>
                      <div className="cell-sub">{t.details}</div>
                      {t.resolution && <div className="cell-sub">✓ {t.resolution}{t.resolvedBy?.name ? ` — ${t.resolvedBy.name}` : ''}</div>}
                    </td>
                    {!user?.department && <td>{DEPARTMENT_LABELS[t.department] || t.department}</td>}
                    <td><span className={`status ${PRIORITY_CLASS[t.priority]}`}>{t.priority}</span></td>
                    <td>
                      {when(t.dueAt)}
                      {isOverdue(t) && <div><span className="status status-red">Overdue</span></div>}
                      {t.escalationLevel > 0 && <div className="cell-sub escalation-note">{ESCALATION_TEXT[t.escalationLevel]}{t.escalatedAt ? ` · ${when(t.escalatedAt)}` : ''}</div>}
                    </td>
                    <td><span className={`status ${STATUS_CLASS[t.status]}`}>{t.status}</span></td>
                    <td>
                      {isSupervisor && t.status !== 'Resolved' ? (
                        <select className="cell-select" value={t.assignee?._id || ''} onChange={(e) => update(t, { assignee: e.target.value || null })}>
                          <option value="">Unassigned</option>
                          {team.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
                        </select>
                      ) : (
                        t.assignee?.name || '—'
                      )}
                    </td>
                    {canWork && (
                      <td>
                        <div className="row-actions task-actions">
                          {t.status === 'Open' && <button className="secondary-button" onClick={() => update(t, { status: 'In Progress' })}>Start</button>}
                          {t.status !== 'Resolved' && <button className="primary-button" onClick={() => setResolving(t)}>Resolve</button>}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {resolving && (
        <ResolveModal
          title={`Resolve: ${resolving.title}`}
          onClose={() => setResolving(null)}
          onSave={async (note) => {
            await update(resolving, { status: 'Resolved', resolution: note });
            setResolving(null);
          }}
        />
      )}
    </div>
  );
}

// Small modal asking for a resolution note (required)
export function ResolveModal({ title, onClose, onSave }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            await onSave(note.trim());
            setSaving(false);
          }}
        >
          <label className="span-2">
            <span>What was done? (required)</span>
            <textarea rows={4} required value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving || !note.trim()}>{saving ? 'Saving…' : 'Resolve'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}