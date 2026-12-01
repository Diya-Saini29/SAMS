import { useEffect, useMemo, useState } from 'react';
import { Route, Plus, Trash2, X, RefreshCw, ArrowRight } from 'lucide-react';
import { flightsApi, journeysApi } from '../lib/api';
import { Badge, hhmm } from './dashboards/shared';

const STATE_CLASS = { 'On track': 'status-green', 'Potential impact': 'status-orange', Disrupted: 'status-red' };
const day = (v) => new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

// Passenger "My Journeys" (SRS FR-4.2 – FR-4.4): register trips, see alerts for own flights only
export default function MyJourneys() {
  const [journeys, setJourneys] = useState([]);
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [j, f] = await Promise.all([journeysApi.list(), flightsApi.list()]);
      setJourneys(j.data.data || []);
      setFlights(f.data.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load your journeys.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const remove = async (j) => {
    if (!window.confirm(`Remove journey "${j.title || 'Untitled'}"?`)) return;
    try {
      await journeysApi.remove(j._id);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Could not remove journey.');
    }
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><Route size={24} /></div>
          <div>
            <h1>My Journeys</h1>
            <p>Alerts here are only about your own flights.</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
          <button className="primary-button" onClick={() => setAdding(true)}><Plus size={18} />Add journey</button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {loading && <p className="empty-note">Loading…</p>}
      {!loading && journeys.length === 0 && !error && (
        <div className="card empty-note">No journeys yet. Click <b>Add journey</b> and choose your flights.</div>
      )}

      <div className="journey-list">
        {journeys.map((j) => (
          <div key={j._id} className="card journey-item">
            <div className="journey-top">
              <div>
                <h3>{j.title || 'My journey'}</h3>
                <span className={`status ${STATE_CLASS[j.state] || 'status-gray'}`}>{j.state}</span>
              </div>
              <button className="icon-button" title="Remove" onClick={() => remove(j)}><Trash2 size={16} /></button>
            </div>

            <div className="segments">
              {j.segments.map((s, i) => (
                <div key={s.order} className="segment-wrap">
                  {i > 0 && <ArrowRight className="segment-arrow" size={18} />}
                  <div className="segment">
                    <b>{s.flight?.flightNumber || 'Flight removed'}</b>
                    <span>{s.flight?.origin} → {s.flight?.destination}</span>
                    <small>{s.flight ? `${day(s.flight.departureTime)} · ${hhmm(s.flight.departureTime)} – ${hhmm(s.flight.arrivalTime)}` : ''}</small>
                    <small>Gate {s.flight?.gate || '—'}</small>
                    <Badge value={s.flight?.status} />
                  </div>
                </div>
              ))}
            </div>

            {j.alerts.length > 0 && (
              <ul className="attention-list">
                {j.alerts.map((a, i) => (
                  <li key={i} className={a.level === 'info' ? '' : a.level}>
                    <span>{a.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {adding && <AddJourney flights={flights} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </div>
  );
}

// Form: title + up to 4 flights. The backend checks the route connects and times are in order.
function AddJourney({ flights, onClose, onSaved }) {
  const [title, setTitle] = useState('');
  const [legs, setLegs] = useState(['']);
  const [saving, setSaving] = useState(false);

  const sorted = useMemo(() => [...flights].sort((a, b) => new Date(a.departureTime) - new Date(b.departureTime)), [flights]);
  const label = (f) => `${f.flightNumber} · ${f.origin} → ${f.destination} · ${day(f.departureTime)} ${hhmm(f.departureTime)}`;

  // After leg 1, only offer flights that start where the previous one lands
  const optionsFor = (i) => {
    if (i === 0) return sorted;
    const prev = flights.find((f) => f._id === legs[i - 1]);
    return prev ? sorted.filter((f) => f.origin === prev.destination && new Date(f.departureTime) > new Date(prev.departureTime)) : [];
  };

  const setLeg = (i, value) => setLegs(legs.map((l, k) => (k === i ? value : l)).slice(0, value ? legs.length : i + 1));

  const submit = async (e) => {
    e.preventDefault();
    const chosen = legs.filter(Boolean);
    if (!chosen.length) return alert('Choose at least one flight.');
    setSaving(true);
    try {
      await journeysApi.create({ title: title.trim(), flights: chosen });
      onSaved();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not save journey.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Add journey</h3>
          <button type="button" onClick={onClose}><X /></button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label className="span-2">
            <span>Journey name (optional)</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Delhi to Bengaluru" />
          </label>

          {legs.map((leg, i) => (
            <label key={i} className="span-2">
              <span>Flight {i + 1}{i > 0 ? ' (connection)' : ''}</span>
              <select value={leg} onChange={(e) => setLeg(i, e.target.value)} required={i === 0}>
                <option value="">{i === 0 ? 'Select flight…' : optionsFor(i).length ? 'Select connecting flight…' : 'No connecting flights available'}</option>
                {optionsFor(i).map((f) => (
                  <option key={f._id} value={f._id}>{label(f)}</option>
                ))}
              </select>
            </label>
          ))}

          {legs.length < 4 && legs[legs.length - 1] && (
            <button type="button" className="secondary-button span-2" onClick={() => setLegs([...legs, ''])}>
              <Plus size={16} />Add connecting flight
            </button>
          )}

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save journey'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}