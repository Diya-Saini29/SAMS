import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { notificationsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { linkForNotification } from '../lib/navItems';

const when = (v) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Full inbox: own, department and role notifications (SRS FR-5.5)
export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [onlyNew, setOnlyNew] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const r = await notificationsApi.list({ status: onlyNew ? 'unacknowledged' : undefined, limit: 100 });
      setRows(r.data.data || []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [onlyNew]); // eslint-disable-line react-hooks/exhaustive-deps

  const ack = async (n) => {
    await notificationsApi.acknowledge(n._id).catch(() => {});
    load();
  };

  return (
    <div className="fade-in">
      <div className="resource-heading">
        <div className="resource-title">
          <div className="resource-icon"><Bell size={24} /></div>
          <div>
            <h1>Notifications</h1>
            <p>Acknowledging means "seen" — it does not complete a task.</p>
          </div>
        </div>
        <div className="resource-actions">
          <button className={onlyNew ? 'primary-button' : 'secondary-button'} onClick={() => setOnlyNew(!onlyNew)}>
            {onlyNew ? 'Showing new only' : 'Show new only'}
          </button>
          <button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={18} /></button>
        </div>
      </div>

      <div className="card notif-list">
        {loading ? (
          <p className="empty-note">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="empty-note">No notifications.</p>
        ) : (
          rows.map((n) => (
            <div key={n._id} className={`notif-row ${n.level} ${n.acknowledgedAt ? 'seen' : ''}`}>
              <div className="notif-body" onClick={() => navigate(linkForNotification(n, user))}>
                <b>{n.title}</b>
                <span>{n.message}</span>
                <small>
                  {when(n.createdAt)}
                  {n.recipientKey?.startsWith('dept:') && ' · Department'}
                  {n.acknowledgedAt && ` · Acknowledged${n.acknowledgedBy?.name ? ` by ${n.acknowledgedBy.name}` : ''}`}
                </small>
              </div>
              {!n.acknowledgedAt && (
                <button className="secondary-button" onClick={() => ack(n)}><Check size={16} />Acknowledge</button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}