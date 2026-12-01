import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks, Bell } from 'lucide-react';
import SectionCard from './SectionCard';
import { actionItemsApi, notificationsApi } from '../lib/api';

const isOverdue = (t) => t.dueAt && new Date(t.dueAt) < new Date();
const due = (v) => (v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

// Department dashboard widget: open tasks + new notifications (SRS FR-9.2)
export default function DeptInbox() {
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);

  useEffect(() => {
    actionItemsApi.list({ status: 'open' }).then((r) => setTasks(r.data.data || [])).catch(() => {});
    notificationsApi.list({ status: 'unacknowledged', limit: 5 }).then((r) => setNotes(r.data.data || [])).catch(() => {});
  }, []);

  return (
    <div className="inbox-grid">
      <SectionCard title={`Open tasks (${tasks.length})`} icon={ListChecks} action={<Link className="view-all" to="/tasks">All tasks</Link>}>
        {tasks.length === 0 ? (
          <p className="empty-note">No open tasks.</p>
        ) : (
          <ul className="attention-list">
            {tasks.slice(0, 5).map((t) => (
              <li key={t._id} className={isOverdue(t) ? 'danger' : t.priority === 'High' ? 'warn' : ''}>
                <b>{t.title}</b>
                <span>{t.details} · due {due(t.dueAt)}{isOverdue(t) ? ' · OVERDUE' : ''}{t.assignee?.name ? ` · ${t.assignee.name}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="New notifications" icon={Bell} action={<Link className="view-all" to="/notifications">Inbox</Link>}>
        {notes.length === 0 ? (
          <p className="empty-note">Nothing new.</p>
        ) : (
          <ul className="attention-list">
            {notes.map((n) => (
              <li key={n._id} className={n.level === 'info' ? '' : n.level}>
                <b>{n.title}</b>
                <span>{n.message}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}