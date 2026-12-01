import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check } from 'lucide-react';
import { notificationsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { linkForNotification } from '../lib/navItems';

const ago = (v) => {
  const m = Math.round((Date.now() - new Date(v)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

// Bell with unread count. Polls every 30 s (SRS 5.2); click shows latest unacknowledged.
export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const box = useRef(null);

  const refreshCount = () => notificationsApi.unreadCount().then((r) => setCount(r.data.count || 0)).catch(() => {});
  const loadItems = () =>
    notificationsApi.list({ status: 'unacknowledged', limit: 8 }).then((r) => setItems(r.data.data || [])).catch(() => setItems([]));

  useEffect(() => {
    refreshCount();
    const t = setInterval(refreshCount, 30000);
    return () => clearInterval(t);
  }, []);

  // close when clicking outside
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const toggle = () => {
    if (!open) loadItems();
    setOpen(!open);
  };

  const ack = async (n, e) => {
    e.stopPropagation();
    await notificationsApi.acknowledge(n._id).catch(() => {});
    setItems((list) => list.filter((x) => x._id !== n._id));
    refreshCount();
  };

  const go = (n) => {
    setOpen(false);
    navigate(linkForNotification(n, user));
  };

  return (
    <div className="bell-wrap" ref={box}>
      <button className="bell" type="button" aria-label="Notifications" onClick={toggle}>
        <Bell size={22} />
        {count > 0 && <span className="bell-count">{count > 99 ? '99+' : count}</span>}
      </button>

      {open && (
        <div className="bell-panel">
          <div className="bell-panel-head">
            <b>Notifications</b>
            <Link to="/notifications" onClick={() => setOpen(false)}>View all</Link>
          </div>
          {items.length === 0 ? (
            <p className="empty-note">You're all caught up.</p>
          ) : (
            items.map((n) => (
              <div key={n._id} className={`bell-item ${n.level}`} onClick={() => go(n)}>
                <div>
                  <b>{n.title}</b>
                  <span>{n.message}</span>
                  <small>{ago(n.createdAt)}</small>
                </div>
                <button type="button" title="Acknowledge" onClick={(e) => ack(n, e)}>
                  <Check size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}