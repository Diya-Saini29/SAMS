import { useEffect, useState } from 'react';
import { MessageCircleQuestion, Plus, RefreshCw, X } from 'lucide-react';
import { enquiriesApi, journeysApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const STATUS_CLASS = { Open: 'status-orange', Answered: 'status-green', Closed: 'status-gray' };
const when = (v) => (v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

// Service enquiries (SRS Table 2.3). Passengers ask; Passenger Services replies.
export default function Enquiries() {
  const { can } = useAuth();
  const isPassenger = can('enquiries', 'create');
  const canReply = can('enquiries', 'update');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [onlyOpen, setOnlyOpen] = useState(!isPassenger);
  const [asking, setAsking] = useState(false);
  const [replying, setReplying] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await enquiriesApi.list(onlyOpen ? { status: 'Open' } : {});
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

  const close = async (q) => {
    try {
      await enquiriesApi.update(q._id, { status: 'Closed' });
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Update failed');
    }
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><MessageCircleQuestion size={24} /></div>
          <div>
            <h1>{isPassenger ? 'Help & Enquiries' : 'Service Enquiries'}</h1>
            <p>{isPassenger ? 'Ask Passenger Services — you get an alert when they reply.' : 'Questions from passengers waiting for a reply.'}</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className={onlyOpen ? 'primary-button' : 'secondary-button'} onClick={() => setOnlyOpen(!onlyOpen)}>
            {onlyOpen ? 'Open only' : 'Showing all'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
          {isPassenger && <button className="primary-button" onClick={() => setAsking(true)}><Plus size={18} />New enquiry</button>}
        </div>
      </div>

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Sent</th>
                {!isPassenger && <th>Passenger</th>}
                <th>Enquiry</th>
                <th>Reply</th>
                <th>Status</th>
                {canReply && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="empty">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan="6" className="empty">{onlyOpen ? 'No open enquiries.' : 'No enquiries yet.'}</td></tr>
              ) : (
                rows.map((q) => (
                  <tr key={q._id}>
                    <td>{when(q.createdAt)}</td>
                    {!isPassenger && <td><b>{q.passenger?.name || '—'}</b><div className="cell-sub">{q.passenger?.email}</div></td>}
                    <td>
                      <b>{q.subject}</b>
                      <div className="cell-sub">{q.message}</div>
                      {q.flight && <div className="cell-sub">Flight {q.flight.flightNumber} · {q.flight.status}</div>}
                    </td>
                    <td>
                      {q.reply ? (
                        <>
                          {q.reply}
                          <div className="cell-sub">{q.repliedBy?.name || 'Passenger Services'} · {when(q.repliedAt)}</div>
                        </>
                      ) : (
                        <span className="cell-sub">Waiting for reply</span>
                      )}
                    </td>
                    <td><span className={`status ${STATUS_CLASS[q.status]}`}>{q.status}</span></td>
                    {canReply && (
                      <td>
                        <div className="row-actions task-actions">
                          {q.status !== 'Closed' && <button className="primary-button" onClick={() => setReplying(q)}>{q.reply ? 'Edit reply' : 'Reply'}</button>}
                          {q.status === 'Answered' && <button className="secondary-button" onClick={() => close(q)}>Close</button>}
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

      {asking && <AskModal onClose={() => setAsking(false)} onSaved={() => { setAsking(false); load(); }} />}
      {replying && <ReplyModal enquiry={replying} onClose={() => setReplying(null)} onSaved={() => { setReplying(null); load(); }} />}
    </div>
  );
}

function AskModal({ onClose, onSaved }) {
  const [flights, setFlights] = useState([]);
  const [form, setForm] = useState({ subject: '', message: '', flight: '' });
  const [saving, setSaving] = useState(false);

  // Only flights from the passenger's own journeys
  useEffect(() => {
    journeysApi
      .list()
      .then((r) => {
        const all = (r.data.data || []).flatMap((j) => (j.segments || []).map((s) => s.flight).filter(Boolean));
        setFlights([...new Map(all.map((f) => [f._id, f])).values()]);
      })
      .catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await enquiriesApi.create({ ...form, flight: form.flight || null });
      onSaved();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not send enquiry');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Ask Passenger Services</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>
            <span>Subject</span>
            <input required maxLength={120} value={form.subject} onChange={set('subject')} placeholder="e.g. Wheelchair assistance" />
          </label>
          <label>
            <span>Flight (optional)</span>
            <select value={form.flight} onChange={set('flight')}>
              <option value="">{flights.length ? 'Not about a flight' : 'No journeys saved'}</option>
              {flights.map((f) => <option key={f._id} value={f._id}>{f.flightNumber} · {f.origin} → {f.destination}</option>)}
            </select>
          </label>
          <label className="span-2">
            <span>Your question</span>
            <textarea rows={4} required maxLength={2000} value={form.message} onChange={set('message')} />
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving}>{saving ? 'Sending…' : 'Send'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReplyModal({ enquiry, onClose, onSaved }) {
  const [text, setText] = useState(enquiry.reply || '');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await enquiriesApi.update(enquiry._id, { reply: text.trim() });
      onSaved();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not send reply');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Reply: {enquiry.subject}</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <div className="span-2 enquiry-question">
            <small>{enquiry.passenger?.name || 'Passenger'} asked</small>
            <p>{enquiry.message}</p>
          </div>
          <label className="span-2">
            <span>Your reply (the passenger gets an alert)</span>
            <textarea rows={4} required value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving || !text.trim()}>{saving ? 'Sending…' : 'Send reply'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}