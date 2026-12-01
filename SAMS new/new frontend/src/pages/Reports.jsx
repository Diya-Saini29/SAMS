import { useEffect, useState } from 'react';
import { BarChart3, Plane, BriefcaseBusiness, Users, UserRound, Bus, ArrowUpRight } from 'lucide-react';
import { flightsApi, luggageApi, visitorsApi, staffApi, transportApi, baggageIssuesApi, actionItemsApi, maintenanceIssuesApi, enquiriesApi } from '../lib/api';
import SectionCard from '../components/SectionCard';

// Every number on this page is counted from the database (SRS FR-9.5, NFR-14).
// A module this role cannot read shows "No access" instead of a made-up value.
export default function Reports() {
  const [d, setD] = useState(null);

  useEffect(() => {
    Promise.allSettled([
      flightsApi.list(),
      luggageApi.list(),
      visitorsApi.list(),
      staffApi.list(),
      transportApi.list(),
      baggageIssuesApi.list(),
      actionItemsApi.list({ status: 'open' }),
      maintenanceIssuesApi.list(),
      enquiriesApi.list(),
    ]).then((r) => {
      const g = (i) => (r[i].status === 'fulfilled' ? r[i].value.data.data || [] : null);
      setD({ f: g(0), l: g(1), v: g(2), s: g(3), t: g(4), issues: g(5), tasks: g(6), mnt: g(7), enq: g(8) });
    });
  }, []);

  if (!d) return <p className="empty-note">Loading reports…</p>;

  const count = (list, test = () => true) => (list ? list.filter(test).length : 'No access');
  const now = new Date();

  const cards = [
    ['Flights', Plane, count(d.f)],
    ['Baggage records', BriefcaseBusiness, count(d.l)],
    ['Visitors', Users, count(d.v)],
    ['Active staff', UserRound, count(d.s, (x) => x.status === 'Active')],
    ['Transport services', Bus, count(d.t)],
  ];

  const health = [
    ['Delayed flights', 'Flights with status Delayed', count(d.f, (f) => f.status === 'Delayed')],
    ['Cancelled flights', 'Flights with status Cancelled', count(d.f, (f) => f.status === 'Cancelled')],
    ['Lost bags', 'Luggage with status lost', count(d.l, (b) => b.status === 'lost')],
    ['Open baggage issues', 'Baggage issues not yet resolved', count(d.issues, (i) => i.status !== 'Resolved')],
    ['Cancelled transport', 'Transport services with status Cancelled', count(d.t, (t) => t.status === 'Cancelled')],
    ['Open maintenance issues', 'Equipment / gate issues not yet fixed', count(d.mnt, (i) => i.status !== 'Resolved')],
    ['Open enquiries', 'Passenger enquiries without a reply', count(d.enq, (q) => q.status === 'Open')],
    ['Overdue tasks', 'Open tasks past their due time', count(d.tasks, (t) => t.dueAt && new Date(t.dueAt) < now)],
  ];

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div>
          <div className="resource-title">
            <div className="resource-icon"><BarChart3 /></div>
            <div>
              <h1>Reports & Analytics</h1>
              <p>Live counts from the database · {now.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="report-cards">
        {cards.map(([name, Icon, value]) => (
          <div className="report-card card" key={name}>
            <Icon />
            <strong>{value}</strong>
            <span>{name}</span>
          </div>
        ))}
      </div>

      <div className="report-grid">
        <SectionCard title="Operational health" icon={BarChart3}>
          <div className="report-list">
            {health.map(([title, hint, value]) => (
              <div className="report-row" key={title}>
                <div className="report-icon"><ArrowUpRight size={18} /></div>
                <div><b>{title}</b><small>{hint}</small></div>
                <span>{value}</span>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Modules in this build" icon={BarChart3}>
          <div className="coverage-grid">
            {['Flight Management', 'Luggage & Baggage Issues', 'Visitor Management', 'Staff Management', 'Transportation', 'Incidents, Approvals & Audit', 'Maintenance', 'Passenger Services'].map((x) => (
              <div key={x}><b>{x}</b></div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}