import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench, Plus, RefreshCw, X } from 'lucide-react';
import { maintenanceIssuesApi, flightsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ResolveModal } from './Tasks';
import { timelinePath } from './Incidents';

const SEVERITY_CLASS = { Low: 'status-gray', Medium: 'status-blue', High: 'status-orange', Critical: 'status-red' };
const STATUS_CLASS = { Open: 'status-blue', 'In Repair': 'status-orange', Resolved: 'status-green' };
const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Maintenance issues (SRS Table 2.3 / 3.8). A gate issue alerts Flight Operations + Ground Transport automatically.
export default function MaintenanceIssues() {
  const { can } = useAuth();
  const canCreate = can('maintenanceIssues', 'create');
  const canUpdate = can('maintenanceIssues', 'update');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [resolving, setResolving] = useState(null);
  const [filter, setFilter] = useState('open');

  const load = async () => {
    setLoading(true);
    try {
      const r = await maintenanceIssuesApi.list();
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
      await maintenanceIssuesApi.update(issue._id, data);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Update failed');
    }
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><Wrench size={24} /></div>
          <div>
            <h1>Maintenance Issues</h1>
            <p>{canCreate ? 'A gate issue alerts Flight Operations and Ground Transport automatically.' : 'Equipment and gate problems reported by Maintenance.'}</p>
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
                <th>Equipment</th>
                <th>Gate</th>
                <th>Issue</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="empty">Loading…</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan="7" className="empty">No maintenance issues.</td></tr>
              ) : (
                shown.map((i) => (
                  <tr key={i._id}>
                    <td>{when(i.createdAt)}<div className="cell-sub">{i.reportedBy?.name}</div></td>
                    <td><b>{i.equipment}</b><div className="cell-sub">{i.location}</div></td>
                    <td>
                      {i.gate ? <b>{i.gate}</b> : '—'}
                      {i.flight && <div className="cell-sub">{i.flight.flightNumber}</div>}
                    </td>
                    <td>
                      {i.description}
                      {i.resolution && <div className="cell-sub">✓ {i.resolution}</div>}
                    </td>
                    <td><span className={`status ${SEVERITY_CLASS[i.severity]}`}>{i.severity}</span></td>
                    <td><span className={`status ${STATUS_CLASS[i.status]}`}>{i.status}</span></td>
                    <td>
                      <div className="row-actions task-actions">
                        {canUpdate && i.status === 'Open' && <button className="secondary-button" onClick={() => update(i, { status: 'In Repair' })}>Start repair</button>}
                        {canUpdate && i.status !== 'Resolved' && <button className="primary-button" onClick={() => setResolving(i)}>Resolve</button>}
                        <Link className="secondary-button" to={timelinePath(`MaintenanceIssue:${i._id}`)}>Timeline</Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {reporting && <ReportMaintenance onClose={() => setReporting(false)} onSaved={() => { setReporting(false); load(); }} />}
      {resolving && (
        <ResolveModal
          title={`Resolve: ${resolving.equipment}${resolving.gate ? ` at gate ${resolving.gate}` : ''}`}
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

function ReportMaintenance({ onClose, onSaved }) {
  const [flights, setFlights] = useState([]);
  const [form, setForm] = useState({ equipment: '', location: '', gate: '', flight: '', severity: 'Medium', description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    flightsApi.list().then((r) => setFlights(r.data.data || [])).catch(() => {});
  }, []);

  const set = (k) => (e) => {
    const value = e.target.value;
    // Picking a flight fills its gate (can still be changed)
    if (k === 'flight') {
      const f = flights.find((x) => x._id === value);
      setForm({ ...form, flight: value, gate: f?.gate || form.gate });
    } else setForm({ ...form, [k]: value });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await maintenanceIssuesApi.create({ ...form, flight: form.flight || null, gate: form.gate.trim() || null });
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
          <h3>Report maintenance issue</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>
            <span>Equipment</span>
            <input required value={form.equipment} onChange={set('equipment')} placeholder="e.g. Jet bridge, Baggage belt 4" />
          </label>
          <label>
            <span>Location</span>
            <input required value={form.location} onChange={set('location')} placeholder="e.g. Terminal 3, pier B" />
          </label>
          <label>
            <span>Affected flight (optional)</span>
            <select value={form.flight} onChange={set('flight')}>
              <option value="">No specific flight</option>
              {flights.map((f) => <option key={f._id} value={f._id}>{f.flightNumber} · gate {f.gate || '—'} · {f.status}</option>)}
            </select>
          </label>
          <label>
            <span>Gate affected (optional)</span>
            <input value={form.gate} onChange={set('gate')} placeholder="e.g. B6" />
          </label>
          <label>
            <span>Severity</span>
            <select value={form.severity} onChange={set('severity')}>
              {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="hint-cell">
            <span>&nbsp;</span>
            <small>With a gate, Flight Ops + Ground Transport are alerted.</small>
          </label>
          <label className="span-2">
            <span>What is wrong?</span>
            <textarea rows={4} required value={form.description} onChange={set('description')} placeholder="e.g. Hydraulic fault — bridge cannot dock" />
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