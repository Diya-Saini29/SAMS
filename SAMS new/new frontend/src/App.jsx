import {Routes,Route,Navigate,useLocation} from 'react-router-dom';
import {AuthProvider,useAuth} from './context/AuthContext';
import Layout from './components/Layout';
import Workspace from './pages/Workspace';
import Flights from './pages/Flights';
import Luggage from './pages/Luggage';
import Visitors from './pages/Visitors';
import Staff from './pages/Staff';
import Transportation from './pages/Transportation';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Users from './pages/Users';
import PublicPortal from './pages/PublicPortal';
import Register from './pages/Register';
import MyJourneys from './pages/MyJourneys';
import Announcements from './pages/Announcements';
import BaggageIssues from './pages/BaggageIssues';
import Tasks from './pages/Tasks';
import Notifications from './pages/Notifications';
import Incidents from './pages/Incidents';
import IncidentTimeline from './pages/IncidentTimeline';
import AuditLogs from './pages/AuditLogs';
import Approvals from './pages/Approvals';
import MaintenanceIssues from './pages/MaintenanceIssues';
import Enquiries from './pages/Enquiries';
import PassengerUpdates from './pages/PassengerUpdates';
// Allow: hides a page the user has no read permission for (backend still enforces it)
function Allow({resource,children}){const{can}=useAuth();return can(resource,'read')?children:<Navigate to="/dashboard" replace/>}
function Guard({children}){const {user,loading}=useAuth();const loc=useLocation();if(loading)return <div className="loading-screen">Loading SAMS…</div>;return user?children:<Navigate to="/login" replace state={{from:loc}}/>}
export default function App(){return <AuthProvider><Routes><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/><Route path="/public" element={<PublicPortal/>}/><Route element={<Guard><Layout/></Guard>}><Route index element={<Navigate to="/dashboard" replace/>}/><Route path="dashboard" element={<Workspace/>}/><Route path="flights" element={<Allow resource="flights"><Flights/></Allow>}/><Route path="luggage" element={<Allow resource="luggage"><Luggage/></Allow>}/><Route path="visitors" element={<Allow resource="visitors"><Visitors/></Allow>}/><Route path="staff" element={<Allow resource="staff"><Staff/></Allow>}/><Route path="transportation" element={<Allow resource="transportation"><Transportation/></Allow>}/><Route path="users" element={<Allow resource="users"><Users/></Allow>}/><Route path="journeys" element={<Allow resource="journeys"><MyJourneys/></Allow>}/><Route path="announcements" element={<Allow resource="announcements"><Announcements/></Allow>}/><Route path="baggage-issues" element={<Allow resource="baggageIssues"><BaggageIssues/></Allow>}/><Route path="tasks" element={<Allow resource="actionItems"><Tasks/></Allow>}/><Route path="notifications" element={<Notifications/>}/><Route path="incidents" element={<Allow resource="incidents"><Incidents/></Allow>}/><Route path="incidents/:key" element={<Allow resource="incidents"><IncidentTimeline/></Allow>}/><Route path="audit-logs" element={<Allow resource="auditLogs"><AuditLogs/></Allow>}/><Route path="approvals" element={<Allow resource="changeRequests"><Approvals/></Allow>}/><Route path="maintenance" element={<Allow resource="maintenanceIssues"><MaintenanceIssues/></Allow>}/><Route path="enquiries" element={<Allow resource="enquiries"><Enquiries/></Allow>}/><Route path="passenger-updates" element={<Allow resource="passengerUpdates"><PassengerUpdates/></Allow>}/><Route path="reports" element={<Reports/>}/><Route path="settings" element={<Settings/>}/></Route><Route path="*" element={<Navigate to="/dashboard" replace/>}/></Routes></AuthProvider>}