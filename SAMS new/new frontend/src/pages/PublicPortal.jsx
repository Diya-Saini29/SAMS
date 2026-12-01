import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plane, Bus, Megaphone, Search, LogIn, UserPlus } from 'lucide-react';
import { publicApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import SectionCard from '../components/SectionCard';
import { Badge, DataTable, hhmm, byTime } from './dashboards/shared';

const day = (v) => new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

// Public portal — no login (SRS FR-4.1). Only allow-listed public fields come from the API.
export default function PublicPortal() {
  const { user } = useAuth();
  const [flights, setFlights] = useState([]);
  const [transport, setTransport] = useState([]);
  const [news, setNews] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const r = await Promise.allSettled([publicApi.flights(), publicApi.transport(), publicApi.announcements()]);
    const get = (i) => (r[i].status === 'fulfilled' ? r[i].value.data.data || [] : []);
    setFlights(get(0));
    setTransport(get(1));
    setNews(get(2));
    setError(r.every((x) => x.status === 'rejected') ? 'Could not reach the airport server.' : '');
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000); // refresh every minute
    return () => clearInterval(timer);
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = [...flights].sort(byTime('departureTime'));
    if (!q) return rows;
    return rows.filter((f) => [f.flightNumber, f.airline, f.origin, f.destination].join(' ').toLowerCase().includes(q));
  }, [flights, query]);

  return (
    <div className="public-page">
      <header className="public-head">
        <div className="brand">
          <div className="brand-mark"><Plane size={24} /></div>
          <div className="brand-copy">
            <strong>SAMS</strong>
            <small>Live airport information</small>
          </div>
        </div>
        <div className="public-actions">
          {user ? (
            <Link className="primary-button" to="/dashboard">Go to my account</Link>
          ) : (
            <>
              <Link className="secondary-button" to="/login"><LogIn size={16} />Sign in</Link>
              <Link className="primary-button" to="/register"><UserPlus size={16} />Passenger sign up</Link>
            </>
          )}
        </div>
      </header>

      <main className="public-main">
        {error && <div className="error-box">{error}</div>}

        {news.length > 0 && (
          <div className="announce-strip">
            {news.map((a) => (
              <div key={a._id} className="announce-item">
                <Megaphone size={18} />
                <div>
                  <b>{a.title}</b>
                  <span>{a.body}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <SectionCard
          title="Flight board"
          icon={Plane}
          action={
            <div className="search-wrap public-search">
              <Search size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Flight, airline or city" />
            </div>
          }
        >
          <DataTable
            rows={shown}
            empty="No flights found."
            columns={[
              { label: 'Flight', render: (f) => <b>{f.flightNumber}</b> },
              { label: 'Airline', render: (f) => f.airline },
              { label: 'From', render: (f) => f.origin },
              { label: 'To', render: (f) => f.destination },
              { label: 'Date', render: (f) => day(f.departureTime) },
              { label: 'Departs', render: (f) => hhmm(f.departureTime) },
              { label: 'Arrives', render: (f) => hhmm(f.arrivalTime) },
              { label: 'Gate', render: (f) => f.gate || '—' },
              { label: 'Status', render: (f) => <Badge value={f.status === 'Scheduled' ? 'On Time' : f.status} /> },
            ]}
          />
        </SectionCard>

        <SectionCard title="Ground transport" icon={Bus}>
          <DataTable
            rows={transport}
            empty="No upcoming transport services."
            columns={[
              { label: 'Time', render: (t) => hhmm(t.scheduledTime) },
              { label: 'Type', render: (t) => t.vehicleType },
              { label: 'Route', render: (t) => t.route },
              { label: 'For flight', render: (t) => t.flight?.flightNumber || '—' },
              { label: 'Status', render: (t) => <Badge kind="transport" value={t.status} /> },
            ]}
          />
        </SectionCard>
      </main>
    </div>
  );
}