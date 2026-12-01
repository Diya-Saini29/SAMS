import {NavLink} from 'react-router-dom';
import {Bell,BarChart3,Settings,LogOut,ScrollText} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {visibleNavItems} from '../lib/navItems';

// Phone menu: main pages + the items that live in the desktop user menu
const EXTRA=[{path:'/notifications',label:'Notifications',icon:Bell},{path:'/reports',label:'Reports',icon:BarChart3},{path:'/audit-logs',label:'Audit log',icon:ScrollText,resource:'auditLogs'},{path:'/settings',label:'Settings',icon:Settings}];

export default function MobileNav({onNavigate}){const{can,logout}=useAuth();return <nav className="mobile-nav">{[...visibleNavItems(can),...EXTRA.filter(i=>!i.resource||can(i.resource,'read'))].map(({path,label,icon:Icon})=><NavLink onClick={onNavigate} key={path} to={path} className={({isActive})=>`nav-link ${isActive?'active':''}`}><Icon size={21}/>{label}</NavLink>)}<button type="button" className="nav-link" onClick={()=>{onNavigate?.();logout()}}><LogOut size={21}/>Sign out</button></nav>}