import { useEffect, useState } from 'react';
import { Send, RefreshCw, Users } from 'lucide-react';
import { passengerUpdatesApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import SectionCard from '../components/SectionCard';
import { Badge, hhmm } from './dashboards/shared';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Passenger Services: send an update to everyone travelling on a flight (SRS Table 2.3).
// Only passenger COUNTS are shown — never who they are.
export default function PassengerUpdates() {
  const { can } = useAuth();
  const canSend = can('passengerUpdates', 'create');
  const [flights, setFlights] = useState([]);
  const [sent, setSent] = useState([]);
  const [form, setForm] = useState({ flight: '', title: '', message: '' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [f, s] = await Promise.allSettled([passengerUpdatesApi.flights(), passengerUpdatesApi.list()]);
    if (f.status === 'fulfilled') setFlights(f.value.data.data || []);
    if (s.status === 'fulfilled') setSent(s.value.data.data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const chosen = flights.find((f) => f._id === form.flight);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await passengerUpdatesApi.send(form);
      alert(r.data.message);
      setForm({ flight: '', title: '', message: '' });
      load();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not send update');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><Send size={24} /></div>
          <div>
            <h1>Passenger Updates</h1>
            <p>Message every passenger with a journey on a flight.</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      <div className="ws-grid">
        <SectionCard title="Journeys per flight" icon={Users}>
          <div className="table-scroll">
            <table className="flight-table">
              <thead>
                <tr><th>Departs</th><th>Flight</th><th>Route</th><th>Gate</th><th>Status</th><th>Passengers</th></tr>
              </thead>
              <tbody>
                {flights.length === 0 ? (
                  <tr><td colSpan="6" className="empty">No flights.</td></tr>
                ) : (
                  flights.map((f) => (
                    <tr key={f._id} className={form.flight === f._id ? 'row-selected' : ''}>
                      <td>{hhmm(f.departureTime)}</td>
                      <td><b>{f.flightNumber}</b></td>
                      <td>{f.origin} → {f.destination}</td>
                      <td>{f.gate || '—'}</td>
                      <td><Badge value={f.status} /></td>
                      <td>
                        {f.passengers}
                        {canSend && f.passengers > 0 && (
                          <button type="button" className="link-button" onClick={() => setForm({ ...form, flight: f._id })}>Message</button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {canSend && (
          <SectionCard title="Send update" icon={Send}>
            <form className="update-form" onSubmit={submit}>
              <label>
                <span>Flight</span>
                <select required value={form.flight} onChange={set('flight')}>
                  <option value="">Select flight…</option>
                  {flights.map((f) => <option key={f._id} value={f._id}>{f.flightNumber} · {f.passengers} passenger{f.passengers === 1 ? '' : 's'}</option>)}
                </select>
              </label>
              <label>
                <span>Title</span>
                <input required maxLength={120} value={form.title} onChange={set('title')} placeholder="e.g. Boarding moved to gate B2" />
              </label>
              <label>
                <span>Message</span>
                <textarea rows={4} required maxLength={500} value={form.message} onChange={set('message')} />
              </label>
              {chosen && <small className="cell-sub">Goes to {chosen.passengers} passenger{chosen.passengers === 1 ? '' : 's'} on {chosen.flightNumber}.</small>}
              <button className="primary-button" disabled={saving}>{saving ? 'Sending…' : 'Send update'}</button>
            </form>
          </SectionCard>
        )}
      </div>

      <SectionCard title="Sent updates" icon={Send}>
        <div className="table-scroll">
          <table className="flight-table">
            <thead>
              <tr><th>Sent</th><th>Flight</th><th>Update</th><th>By</th><th>Delivered</th><th>Seen</th></tr>
            </thead>
            <tbody>
              {sent.length === 0 ? (
                <tr><td colSpan="6" className="empty">No updates sent yet.</td></tr>
              ) : (
                sent.map((u) => (
                  <tr key={u._id}>
                    <td>{when(u.sentAt)}</td>
                    <td><b>{u.flightNumber}</b></td>
                    <td><b>{u.title}</b><div className="cell-sub">{u.message}</div></td>
                    <td>{u.sentBy}</td>
                    <td>{u.recipients}</td>
                    <td>{u.seen}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}