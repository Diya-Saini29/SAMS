import axios from 'axios';
const api=axios.create({baseURL:import.meta.env.VITE_API_URL||'http://localhost:5000/api',headers:{'Content-Type':'application/json'}});
api.interceptors.request.use(config=>{const token=localStorage.getItem('sams_token');if(token)config.headers.Authorization=`Bearer ${token}`;return config});
api.interceptors.response.use(r=>r,e=>{if(e.response?.status===401){localStorage.removeItem('sams_token');localStorage.removeItem('sams_user');}return Promise.reject(e)});
const resource=name=>({list:()=>api.get(`/${name}`),get:id=>api.get(`/${name}/${id}`),create:data=>api.post(`/${name}`,data),update:(id,data)=>api.put(`/${name}/${id}`,data),remove:id=>api.delete(`/${name}/${id}`)});
export const authApi={login:data=>api.post('/auth/login',data),register:data=>api.post('/auth/register',data),me:()=>api.get('/auth/me')};
export const flightsApi=resource('flights');
export const luggageApi=resource('luggage');
export const visitorsApi=resource('visitors');
export const staffApi=resource('staff');
export const transportApi=resource('transportation');
// Admin user management uses PATCH for updates; users are deactivated, not deleted
export const usersApi={...resource('admin/users'),update:(id,data)=>api.patch(`/admin/users/${id}`,data)};
export const departmentsApi={list:()=>api.get('/departments')};
// Public portal — no login needed
export const publicApi={flights:()=>api.get('/public/flights'),transport:()=>api.get('/public/transport'),announcements:()=>api.get('/public/announcements')};
// Passenger's own journeys
export const journeysApi={list:()=>api.get('/passenger/journeys'),create:data=>api.post('/passenger/journeys',data),update:(id,data)=>api.patch(`/passenger/journeys/${id}`,data),remove:id=>api.delete(`/passenger/journeys/${id}`)};
export const announcementsApi=resource('announcements');
// Coordination (Phase 4)
export const baggageIssuesApi={list:()=>api.get('/baggage-issues'),create:data=>api.post('/baggage-issues',data),update:(id,data)=>api.patch(`/baggage-issues/${id}`,data)};
export const notificationsApi={list:(params={})=>api.get('/notifications',{params}),unreadCount:()=>api.get('/notifications/unread-count'),acknowledge:id=>api.post(`/notifications/${id}/acknowledge`)};
export const actionItemsApi={list:(params={})=>api.get('/action-items',{params}),team:()=>api.get('/action-items/team'),update:(id,data)=>api.patch(`/action-items/${id}`,data)};
// Incident timeline + audit trail (Phase 5)
export const incidentsApi={list:(params={})=>api.get('/incidents',{params}),timeline:key=>api.get(`/incidents/${encodeURIComponent(key)}/timeline`)};
export const auditLogsApi={list:(params={})=>api.get('/audit-logs',{params})};
// Approvals for sensitive changes (Phase 6)
export const changeRequestsApi={list:(params={})=>api.get('/change-requests',{params}),approve:(id,note)=>api.post(`/change-requests/${id}/approve`,{note}),reject:(id,reason)=>api.post(`/change-requests/${id}/reject`,{reason}),review:(id,note)=>api.post(`/change-requests/${id}/review`,{note})};
// Central Admin overview (Phase 7, SRS FR-9.3)
export const overviewApi={get:()=>api.get('/admin/overview')};
// Maintenance + Passenger Services (Phase 8)
export const maintenanceIssuesApi={list:()=>api.get('/maintenance-issues'),create:data=>api.post('/maintenance-issues',data),update:(id,data)=>api.patch(`/maintenance-issues/${id}`,data)};
export const enquiriesApi={list:(params={})=>api.get('/enquiries',{params}),create:data=>api.post('/enquiries',data),update:(id,data)=>api.patch(`/enquiries/${id}`,data)};
export const passengerUpdatesApi={list:()=>api.get('/passenger-updates'),flights:()=>api.get('/passenger-updates/flights'),send:data=>api.post('/passenger-updates',data)};
export default api;