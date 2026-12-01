import {LayoutDashboard,Plane,Briefcase,Users,UserRound,Bus,ShieldCheck,Route,Megaphone,AlertTriangle,ListChecks,History,ClipboardCheck,Wrench,MessageCircleQuestion,Send} from 'lucide-react';

// resource/action = permission needed to see the item (resource null = everyone signed in)
// Reports and Settings live in the user menu (top-right) to keep this bar short.
export const NAV_ITEMS = [
  {path:'/dashboard',label:'Dashboard',icon:LayoutDashboard,resource:null},
  {path:'/journeys',label:'My Journeys',icon:Route,resource:'journeys',action:'create'}, // passengers only
  {path:'/flights',label:'Flights',icon:Plane,resource:'flights'},
  {path:'/luggage',label:'Luggage',icon:Briefcase,resource:'luggage'},
  {path:'/baggage-issues',label:'Issues',icon:AlertTriangle,resource:'baggageIssues'},
  {path:'/maintenance',label:'Maintenance',icon:Wrench,resource:'maintenanceIssues'},
  {path:'/transportation',label:'Transport',icon:Bus,resource:'transportation'},
  {path:'/enquiries',label:'Enquiries',icon:MessageCircleQuestion,resource:'enquiries'},
  {path:'/passenger-updates',label:'Updates',icon:Send,resource:'passengerUpdates'},
  {path:'/tasks',label:'Tasks',icon:ListChecks,resource:'actionItems'},
  {path:'/incidents',label:'Incidents',icon:History,resource:'incidents'},
  {path:'/approvals',label:'Approvals',icon:ClipboardCheck,resource:'changeRequests'},
  {path:'/visitors',label:'Visitors',icon:Users,resource:'visitors'},
  {path:'/staff',label:'Staff',icon:UserRound,resource:'staff'},
  {path:'/announcements',label:'Announcements',icon:Megaphone,resource:'announcements'},
  {path:'/users',label:'Users',icon:ShieldCheck,resource:'users'},
];

export const visibleNavItems = can => NAV_ITEMS.filter(i => !i.resource || can(i.resource, i.action || 'read'));

// Where a notification should take the user. Staff go to the incident timeline.
export const linkForNotification = (n, user) => {
  if (n.entityType === 'ChangeRequest') return '/approvals';
  if (n.entityType === 'ActionItem') return '/tasks';
  if (n.entityType === 'ServiceEnquiry') return '/enquiries';
  const isStaff = user && user.role !== 'passenger';
  if (isStaff && n.entityType && n.entityId && ['BaggageIssue', 'MaintenanceIssue', 'Flight', 'Transportation'].includes(n.entityType)) {
    return `/incidents/${encodeURIComponent(`${n.entityType}:${n.entityId}`)}`;
  }
  if (n.entityType === 'BaggageIssue') return user?.role === 'passenger' ? '/dashboard' : '/baggage-issues';
  if (n.entityType === 'Flight') return user?.role === 'passenger' ? '/journeys' : '/flights';
  if (n.entityType === 'Transportation') return '/transportation';
  return '/notifications';
};