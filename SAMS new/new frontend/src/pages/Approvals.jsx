import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, RefreshCw, X } from 'lucide-react';
import { changeRequestsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENT_LABELS, roleLabel } from '../lib/roles';
import { timelinePath } from './Incidents';

const when = (v) => (v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const STATUS_CLASS = { Pending: 'status-orange', Applied: 'status-green', Rejected: 'status-red', 'Urgent-applied': 'status-red', 'Post-reviewed': 'status-gray' };
const INCIDENT_KEY = /^(Flight|Transportation):[a-f0-9]{24}$/i;

const show = (key, v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (key === 'role') return roleLabel(v);
  if (key === 'department') return DEPARTMENT_LABELS[v] || v;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return when(v);
  return String(v);
};

// Sensitive changes waiting for a decision (SRS F6). Requests are created automatically
// when someone cancels / reschedules / deletes a flight, deletes transport, or changes a role.
export default function Approvals() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [onlyWaiting, setOnlyWaiting] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null); // { cr, mode: 'reject' | 'review' }

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await changeRequestsApi.list(onlyWaiting ? { status: 'pending' } : {});
      setRows(r.data.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load approvals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [onlyWaiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn) => {
    try {
      const r = await fn();
      if (r?.data?.message) alert(r.data.message);
      setDialog(null);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Action failed');
    }
  };

  const approve = (cr) => {
    if (!window.confirm(`Approve and apply now?\n\n${cr.summary}`)) return;
    run(() => changeRequestsApi.approve(cr._id));
  };

  const isAdmin = ['central_admin', 'super_admin'].includes(user?.role);

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><ClipboardCheck size={24} /></div>
          <div>
            <h1>Approvals</h1>
            <p>{isAdmin ? 'Sensitive changes waiting for your decision' : 'Sensitive changes from your department and their decisions'}</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className={onlyWaiting ? 'primary-button' : 'secondary-button'} onClick={() => setOnlyWaiting(!onlyWaiting)}>
            {onlyWaiting ? 'Waiting only' : 'Showing all'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Requested</th>
                <th>Change</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="4" className="empty">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan="4" className="empty">{onlyWaiting ? 'Nothing waiting for approval.' : 'No change requests yet.'}</td></tr>
              ) : (
                rows.map((cr) => {
                  const late = cr.status === 'Pending' && cr.dueAt && new Date(cr.dueAt) < new Date();
                  return (
                    <tr key={cr._id} className={late ? 'row-overdue' : ''}>
                      <td>
                        {when(cr.createdAt)}
                        <div className="cell-sub">{cr.requesterName}{cr.department ? ` · ${DEPARTMENT_LABELS[cr.department] || cr.department}` : ''}</div>
                      </td>
                      <td>
                        <b>{cr.summary}</b>
                        <div className="cell-sub">{cr.typeLabel}</div>
                        <ChangeLines cr={cr} />
                        {cr.urgentReason && <div className="cell-sub urgent-note">Urgent: {cr.urgentReason}</div>}
                        {INCIDENT_KEY.test(cr.correlationId || '') && (
                          <div className="cell-sub"><Link to={timelinePath(cr.correlationId)}>Open timeline</Link></div>
                        )}
                      </td>
                      <td>
                        <span className={`status ${STATUS_CLASS[cr.status] || 'status-gray'}`}>{cr.status}</span>
                        {cr.status === 'Pending' && <div className="cell-sub">{late ? 'Decision overdue' : `Decide by ${when(cr.dueAt)}`}</div>}
                        {cr.reviewerName && <div className="cell-sub">by {cr.reviewerName} · {when(cr.decidedAt)}</div>}
                        {cr.status === 'Rejected' && cr.reason && <div className="cell-sub">Reason: {cr.reason}</div>}
                        {cr.postReviewedBy && <div className="cell-sub">Reviewed by {cr.postReviewedBy}{cr.postReviewNote ? ` — ${cr.postReviewNote}` : ''}</div>}
                      </td>
                      <td>
                        <div className="row-actions task-actions">
                          {cr.canDecide && <button className="primary-button" onClick={() => approve(cr)}>Approve</button>}
                          {cr.canDecide && <button className="secondary-button" onClick={() => setDialog({ cr, mode: 'reject' })}>Reject</button>}
                          {cr.canReview && <button className="primary-button" onClick={() => setDialog({ cr, mode: 'review' })}>Mark reviewed</button>}
                          {!cr.canDecide && !cr.canReview && (
                            <span className="cell-sub">{cr.isMine && cr.status === 'Pending' ? 'Waiting for approver' : '—'}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog && (
        <NoteModal
          title={dialog.mode === 'reject' ? `Reject: ${dialog.cr.summary}` : `Review urgent change: ${dialog.cr.summary}`}
          label={dialog.mode === 'reject' ? 'Reason for rejecting (required)' : 'Review note (optional)'}
          required={dialog.mode === 'reject'}
          button={dialog.mode === 'reject' ? 'Reject' : 'Mark reviewed'}
          onClose={() => setDialog(null)}
          onSave={(text) =>
            run(() => (dialog.mode === 'reject' ? changeRequestsApi.reject(dialog.cr._id, text) : changeRequestsApi.review(dialog.cr._id, text)))
          }
        />
      )}
    </div>
  );
}

// "status: Boarding → Cancelled" lines from the request's current vs proposed values
function ChangeLines({ cr }) {
  const changes = cr.changes || {};
  if (changes.deleted) return <div className="audit-change"><div><b>Record will be deleted</b></div></div>;
  return (
    <div className="audit-change">
      {Object.keys(changes).map((k) => (
        <div key={k}>
          <span className="audit-field">{k}</span>
          <s>{show(k, cr.current?.[k])}</s> → <b>{show(k, changes[k])}</b>
        </div>
      ))}
    </div>
  );
}

function NoteModal({ title, label, required, button, onClose, onSave }) {
  const [text, setText] = useState('');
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
            await onSave(text.trim());
            setSaving(false);
          }}
        >
          <label className="span-2">
            <span>{label}</span>
            <textarea rows={4} required={required} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving || (required && !text.trim())}>{saving ? 'Saving…' : button}</button>
          </div>
        </form>
      </div>
    </div>
  );
}