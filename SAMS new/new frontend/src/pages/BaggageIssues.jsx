import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, X } from 'lucide-react';
import { baggageIssuesApi, flightsApi, luggageApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ResolveModal } from './Tasks';

const SEVERITY_CLASS = { Low: 'status-gray', Medium: 'status-blue', High: 'status-orange', Critical: 'status-red' };
const STATUS_CLASS = { Open: 'status-blue', Investigating: 'status-orange', Resolved: 'status-green' };
const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Baggage issues (SRS FR-3.6). Reporting one notifies departments and creates tasks automatically.
export default function BaggageIssues() {
  const { can } = useAuth();
  const canCreate = can('baggageIssues', 'create');
  const canUpdate = can('baggageIssues', 'update');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [resolving, setResolving] = useState(null);
  const [filter, setFilter] = useState('open');

  const load = async () => {
    setLoading(true);
    try {
      const r = await baggageIssuesApi.list();
      setRows(r.data.data || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => (filter === 'open' ? rows.filter((r) => r.status !== 'Resolved') : rows), [rows, filter]);

  const update = async (issue, data) => {
    try {
      await baggageIssuesApi.update(issue._id, data);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Update failed');
    }
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><AlertTriangle size={24} /></div>
          <div>
            <h1>Baggage Issues</h1>
            <p>Reporting an issue alerts the right departments automatically.</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className="secondary-button" onClick={() => setFilter(filter === 'open' ? 'all' : 'open')}>
            {filter === 'open' ? 'Show resolved too' : 'Open only'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
          {canCreate && <button className="primary-button" onClick={() => setReporting(true)}><Plus size={18} />Report issue</button>}
        </div>
      </div>

      <div className="table-card card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Reported</th>
                <th>Flight</th>
                <th>Bag</th>
                <th>Issue</th>
                <th>Severity</th>
                <th>Status</th>
                {canUpdate && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="empty">Loading…</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan="7" className="empty">No baggage issues.</td></tr>
              ) : (
                shown.map((i) => (
                  <tr key={i._id}>
                    <td>{when(i.createdAt)}<div className="cell-sub">{i.reportedBy?.name}</div></td>
                    <td><b>{i.flight?.flightNumber || '—'}</b><div className="cell-sub">{i.flight ? `${i.flight.origin} → ${i.flight.destination}` : ''}</div></td>
                    <td>{i.luggage?.luggageTag || '—'}</td>
                    <td>
                      {i.description}
                      {i.resolution && <div className="cell-sub">✓ {i.resolution}</div>}
                    </td>
                    <td><span className={`status ${SEVERITY_CLASS[i.severity]}`}>{i.severity}</span></td>
                    <td><span className={`status ${STATUS_CLASS[i.status]}`}>{i.status}</span></td>
                    {canUpdate && (
                      <td>
                        <div className="row-actions task-actions">
                          {i.status === 'Open' && <button className="secondary-button" onClick={() => update(i, { status: 'Investigating' })}>Investigate</button>}
                          {i.status !== 'Resolved' && <button className="primary-button" onClick={() => setResolving(i)}>Resolve</button>}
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

      {reporting && <ReportIssue onClose={() => setReporting(false)} onSaved={() => { setReporting(false); load(); }} />}
      {resolving && (
        <ResolveModal
          title={`Resolve issue on ${resolving.flight?.flightNumber || 'flight'}`}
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

function ReportIssue({ onClose, onSaved }) {
  const [flights, setFlights] = useState([]);
  const [bags, setBags] = useState([]);
  const [form, setForm] = useState({ flight: '', luggage: '', severity: 'Medium', description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.allSettled([flightsApi.list(), luggageApi.list()]).then(([f, l]) => {
      if (f.status === 'fulfilled') setFlights(f.value.data.data || []);
      if (l.status === 'fulfilled') setBags(l.value.data.data || []);
    });
  }, []);

  const bagsOnFlight = bags.filter((b) => String(b.flight?._id || b.flight) === String(form.flight));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value, ...(k === 'flight' ? { luggage: '' } : {}) });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await baggageIssuesApi.create({ ...form, luggage: form.luggage || null });
      onSaved();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not report issue');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Report baggage issue</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>
            <span>Flight</span>
            <select required value={form.flight} onChange={set('flight')}>
              <option value="">Select flight…</option>
              {flights.map((f) => <option key={f._id} value={f._id}>{f.flightNumber} · {f.origin} → {f.destination}</option>)}
            </select>
          </label>
          <label>
            <span>Bag (optional)</span>
            <select value={form.luggage} onChange={set('luggage')} disabled={!form.flight}>
              <option value="">{form.flight ? (bagsOnFlight.length ? 'Not a specific bag' : 'No bags on this flight') : 'Select a flight first'}</option>
              {bagsOnFlight.map((b) => <option key={b._id} value={b._id}>{b.luggageTag} · {b.passengerName} · {b.status}</option>)}
            </select>
          </label>
          <label>
            <span>Severity</span>
            <select value={form.severity} onChange={set('severity')}>
              {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="hint-cell">
            <span>&nbsp;</span>
            <small>High / Critical also alert Flight Operations.</small>
          </label>
          <label className="span-2">
            <span>What happened?</span>
            <textarea rows={4} required value={form.description} onChange={set('description')} placeholder="e.g. Bag not found at loading bay after check-in scan" />
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving}>{saving ? 'Reporting…' : 'Report issue'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}