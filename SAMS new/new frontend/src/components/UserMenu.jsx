import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Settings, BarChart3, Bell, LogOut, ScrollText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { userRoleText } from '../lib/roles';

// Name + role button; opens a small menu instead of logging out straight away
export default function UserMenu() {
  const { user, logout, can } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const name = user?.name || 'User';

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="user-wrap" ref={box}>
      <button className="user-menu" type="button" onClick={() => setOpen(!open)}>
        <span className="avatar">{name.charAt(0).toUpperCase()}</span>
        <span className="user-copy">
          <strong>{name}</strong>
          <small>{userRoleText(user)}</small>
        </span>
        <ChevronDown size={17} />
      </button>

      {open && (
        <div className="user-panel" onClick={() => setOpen(false)}>
          <Link to="/notifications"><Bell size={16} />Notifications</Link>
          <Link to="/reports"><BarChart3 size={16} />Reports</Link>
          {can('auditLogs', 'read') && <Link to="/audit-logs"><ScrollText size={16} />Audit log</Link>}
          <Link to="/settings"><Settings size={16} />Settings</Link>
          <button type="button" onClick={logout}><LogOut size={16} />Sign out</button>
        </div>
      )}
    </div>
  );
}