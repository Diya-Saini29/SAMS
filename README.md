# SAMS — Smart Airport Management System

One web application for an airport: a public flight board, passenger journeys, and a separate workspace for each department — Flight Operations, Baggage Handling, Ground Transport, Maintenance and Passenger Services — plus Central Administration. Departments are linked by events: a change in one department automatically notifies the others, creates follow-up tasks, and is recorded in an incident timeline and audit log. Sensitive changes need approval, and overdue tasks escalate.

Requirements: `SAMS_SRS.pdf` (Group 5). Requirement ids below (FR-x, NFR-x, TC-x) refer to it.

---

## Tech stack

| Part | Technology |
| --- | --- |
| Backend | Node.js 20+, Express 5, Mongoose 9, JWT (1-day expiry), bcryptjs, nodemon |
| Database | MongoDB Atlas |
| Frontend | React 18, Vite 8, react-router-dom 7, axios, Tailwind CSS, lucide-react, recharts |

Three layers: the React frontend calls the Express REST API (`/api/...`) with a JWT; the API checks the user's permission, talks to MongoDB through Mongoose models, and returns JSON.

## Folder structure

```
SAMS new/
├── README.md                    this file
├── new frontend/                React + Vite app
│   ├── .env.example             VITE_API_URL
│   └── src/
│       ├── App.jsx              routes (each wrapped in a permission guard)
│       ├── context/             AuthContext — login state + can(resource, action)
│       ├── lib/                 api.js (all API calls), navItems.js, roles.js
│       ├── components/          ResourcePage (generic CRUD table), Topbar, NotificationBell,
│       │                        UserMenu, DeptInbox, AdminOverview, …
│       └── pages/               Workspace → dashboards/* (one per department + passenger),
│                                Flights, Luggage, Transportation, BaggageIssues, MaintenanceIssues,
│                                Enquiries, PassengerUpdates, Tasks, Incidents, IncidentTimeline,
│                                Approvals, AuditLogs, Users, Visitors, Staff, Announcements,
│                                MyJourneys, PublicPortal, Login, Register, Notifications, Reports, Settings
└── backend original/
    ├── backend/                 Express API
    │   ├── .env.example
    │   ├── package.json
    │   └── src/
    │       ├── server.js        app, routes, JSON 404 + error handler, recovery + escalation timers
    │       ├── config/          db, roles, departments, permissions (one matrix), impactRules,
    │       │                    approvals, escalationRules
    │       ├── middleware/      authMiddleware (protect), authorize, validateId, validateFlightRef, checkVersion
    │       ├── models/          User, Department, Flight, Luggage, Transportation, Visitor, Staff,
    │       │                    PassengerJourney, Announcement, BaggageIssue, MaintenanceIssue,
    │       │                    ServiceEnquiry, OperationalEvent, ImpactRule, Notification,
    │       │                    ActionItem, AuditLog, ChangeRequest
    │       ├── controllers/     one per resource + incident, auditLog, changeRequest, overview, public
    │       ├── routes/          one per resource
    │       ├── services/        eventService, auditService, applyChanges, changeRequestService, escalationService
    │       ├── utils/           pickFields, userResponse, journeyStatus
    │       ├── tools/           testApi.js (automated tests), measure.js (performance)
    │       ├── seed.js          demo data
    │       └── migrateRoles.js  converts old prototype roles
    └── code/, docs/, journals/, project-proposal/, project-report-*/   course repository template
```

## Setup and run (Windows PowerShell)

1. Install Node.js 20 or newer.
2. Backend:
   ```powershell
   cd "backend original\backend"
   npm install
   copy .env.example .env
   ```
   Fill in `.env` (see below).
3. MongoDB Atlas → Security → Network Access → **Add Current IP Address** (repeat when your IP changes).
4. Load demo data: `npm run seed:reset` (⚠️ deletes all SAMS data first).
5. Start the backend: `npm run dev` → `MongoDB connected successfully` and `Server running on port 5000`. Type `rs` + Enter to restart.
6. Frontend (second terminal):
   ```powershell
   cd "new frontend"
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

Run every backend command (`npm run ...`) from the `backend original\backend` folder; from anywhere else npm fails with `ENOENT ... package.json`.

### `.env` keys (backend)

| Key | Meaning |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas connection string |
| `PORT` | API port (5000) |
| `JWT_SECRET` | Long random string: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CLIENT_ORIGIN` | Frontend address(es) allowed by CORS, comma-separated, e.g. `http://localhost:5173` (NFR-11) |
| `DB_ALLOW_INVALID_CERTS` | `false`. Set `true` only if your network breaks TLS certificate checks (local development only) |
| `ESCALATION_CHECK_SECONDS` | Overdue-task check interval, default 60 (FR-8.5) |

The frontend reads `VITE_API_URL` (default `http://localhost:5000/api`) from `new frontend/.env`.

**Never commit or share `.env`** (it is in `.gitignore`). Delete it, and the `node_modules` folders, before zipping the project. If a `.env` was ever shared, change the Atlas password and `JWT_SECRET`.

### Backend scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with auto-restart |
| `npm start` | Start |
| `npm run seed` | Add missing demo data (never deletes) |
| `npm run seed:reset` | ⚠️ Delete all SAMS data, then load fresh demo data |
| `npm run test:api` | Automated API test: TC-01 to TC-16 + security checks (needs fresh demo data and a running backend) |
| `npm run measure` | Performance check for NFR-1 and NFR-3 (backend must be running) |
| `npm run migrate:roles` | Convert accounts from the old prototype roles |

## Demo logins

Password for all: `Sams@123`

| Email | Role | Department |
| --- | --- | --- |
| superadmin@sams.com | Super Admin | — |
| admin@sams.com | Central Admin | — |
| flightops@sams.com | Staff | Flight Operations |
| flightops.supervisor@sams.com | Supervisor | Flight Operations |
| baggage@sams.com | Staff | Baggage Handling |
| baggage.supervisor@sams.com | Supervisor | Baggage Handling |
| transport@sams.com | Staff | Ground Transport |
| transport.supervisor@sams.com | Supervisor | Ground Transport |
| maintenance@sams.com | Staff | Maintenance |
| maintenance.supervisor@sams.com | Supervisor | Maintenance |
| passenger.services@sams.com | Staff | Passenger Services |
| passenger.services.supervisor@sams.com | Supervisor | Passenger Services |
| passenger@sams.com | Passenger | — |

The public portal `/public` needs no login; `/register` always creates a Passenger account.

Demo data includes: a lost bag TAG100003 on AI 203 with an already-overdue Flight Ops task, a pending cancellation of 6E 2041, a B6 jet-bridge maintenance issue on AI 679, a wheelchair enquiry, and passenger@'s journey DEL → BOM (AI 203) → BLR (AI 679).

## Roles and permissions

- Roles: Passenger, Department Staff, Department Supervisor, Central Admin, Super Admin. A role says what you may do; a department says where you work. Only staff and supervisors have a department.
- All access rules live in one file, `config/permissions.js` (FR-2.7), and are checked on the server for every request (FR-2.1). The frontend only hides what the server would refuse.
- A department edits only what it owns (FR-2.3): Flight Ops → flights; Baggage → luggage and baggage issues; Ground Transport → transport; Maintenance → maintenance issues; Passenger Services → enquiry replies, passenger updates, announcements; Central Admin → users, visitors, staff, approvals. Others get read-only summaries (e.g. Flight Ops sees bags without passenger names).
- Passengers see only their own journeys, bags, enquiries and alerts (FR-2.4).
- Supervisors also assign tasks, receive overdue escalations and (Ground Transport) approve transport deletions. Only a Super Admin can create Central Admin accounts.

## Features

| Area | What it does | SRS |
| --- | --- | --- |
| Authentication | Login, register (always Passenger), `/me`; deactivated users blocked at once | F1 |
| Department workspaces | Each role/department lands on its own dashboard | FR-1.5, F9 |
| Operations | Flights, luggage, transport, visitors, staff; luggage/transport must reference a real flight | F3 |
| Public portal + journeys | Public flight/transport board and announcements; passengers register 1–4 connecting flights and see "On track / Potential impact / Disrupted" | F4 |
| Events, notifications, tasks | Baggage issues, delays, gate changes, cancellations, transport disruptions and maintenance issues create events; impact rules notify departments and passengers and create tasks; each event is processed only once (idempotent); acknowledging ≠ completing | F5 |
| Maintenance | Reporting equipment faults; a fault at a gate alerts Flight Ops + Ground Transport and creates "Reassign gate if needed" | F3, Table 3.8 |
| Passenger Services | Replies to passenger enquiries (passenger is notified); sends updates to passengers with a journey on a flight (counts only, no identities) | F3, F4 |
| Incident timeline + audit log | Full history per incident from saved records; append-only audit of who changed what (only changed fields stored) | F7 |
| Approvals | Cancel flight, move departure > 60 min, delete flight/transport, change a user's role → pending until approved; no self-approval; reject needs a reason; Flight Ops supervisor urgent path with later Central Admin review | F6 |
| Overdue escalation | Overdue High/Medium tasks alert the supervisor; High tasks still open 30 min later alert Central Admin | F8 |
| Conflict detection | Saving a record someone else changed first is refused (409); newer data kept | NFR-5 |
| Admin overview | Open incidents, pending approvals, overdue tasks, alert acknowledgement rate | FR-9.3 |

## Security and error handling

| Protection | Where |
| --- | --- |
| Passwords hashed with bcrypt; JWT checked and user reloaded on every request | `authController`, `middleware/authMiddleware.js` |
| One permission matrix, checked on the server | `config/permissions.js`, `middleware/authorize.js` |
| **Field allow-list**: create/update endpoints save only known model fields, so a client cannot hide MongoDB operators like `{"$set": …}` in the body (this previously let staff skip the approval check) or set `_id` / timestamps | `utils/pickFields.js`, used in the flight, luggage, transport, visitor and staff controllers |
| Badly formed ids answer `404 "<record> not found"` instead of a raw database error | `middleware/validateId.js` (`router.param("id", …)` in the route files) |
| Unknown API routes answer JSON 404; broken JSON → 400; any unexpected error → short JSON message, details only in the server log (no stack traces to users) | end of `server.js` |
| CORS limited to `CLIENT_ORIGIN`; TLS to the database | `server.js`, `config/db.js` |

## API (base `/api`)

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Public (no login) | `GET /public/flights`, `/public/transport`, `/public/announcements` |
| Operations | `GET, POST /flights`, `GET, PUT, DELETE /flights/:id`; the same for `/luggage`, `/transportation`, `/visitors`, `/staff` |
| Passenger | `GET, POST /passenger/journeys`, `PATCH, DELETE /passenger/journeys/:id` |
| Announcements | `GET, POST /announcements`, `PUT, DELETE /announcements/:id` |
| Issues | `GET, POST /baggage-issues`, `PATCH /baggage-issues/:id`; the same for `/maintenance-issues` |
| Passenger Services | `GET, POST /enquiries`, `PATCH /enquiries/:id`; `GET /passenger-updates`, `GET /passenger-updates/flights`, `POST /passenger-updates` |
| Coordination | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/acknowledge`; `GET /action-items`, `GET /action-items/team`, `PATCH /action-items/:id` |
| Incidents | `GET /incidents`, `GET /incidents/:key/timeline` |
| Approvals | `GET /change-requests`, `POST /change-requests/:id/approve`, `/reject`, `/review` |
| Administration | `GET, POST /admin/users`, `PATCH /admin/users/:id`, `GET /admin/overview`, `GET /departments`, `GET /audit-logs` |

Responses: `{ success, message?, data?, count? }`. Sensitive changes answer `202 { pending: true }`; edit conflicts answer `409 { conflict: true }`.

## Testing

### Automated (`npm run test:api`)

```powershell
cd "backend original\backend"
npm run seed:reset      # fresh demo data (this test changes it)
npm run test:api        # backend must be running in another terminal; takes about 1 minute
npm run seed:reset      # clean demo data again afterwards
```

It logs in as the demo users and calls the API like the frontend does, then checks the database directly for TC-07 and TC-13. Result on 3 Nov 2026: **47/47 passed**.

### SRS test cases

| TC | Scenario | Expected | How to test | Result |
| --- | --- | --- | --- | --- |
| TC-01 | Public user creates/updates a flight | 401, no change | `POST /api/flights` without a token | Pass |
| TC-02 | Registration sends role admin | Passenger account | `/register` or `POST /auth/register` with `"role":"admin"` | Pass |
| TC-03 | Staff login | Own department workspace | Log in as flightops@, baggage@, transport@ | Pass |
| TC-04 | Baggage staff change a flight gate | 403, unchanged | `PUT /api/flights/:id` with baggage@'s token | Pass |
| TC-05 | Passenger requests another passenger's bag | Nothing returned | `GET /api/luggage/<other bag id>` as passenger@ → 404 | Pass |
| TC-06 | Baggage issue reported | Issue + event saved | baggage@ → Issues → Report issue; open Incidents | Pass |
| TC-07 | Same event processed twice | No duplicates | `test:api` re-processes every event; counts unchanged | Pass |
| TC-08 | Notification acknowledged | Task still open | flightops@ acknowledges alert; task still Open | Pass |
| TC-09 | Flight cancellation submitted | Flight unchanged while pending | flightops@ cancels a flight → "Sent for approval" | Pass |
| TC-10 | Requester approves own request | 403 | `POST /change-requests/:id/approve` with requester's token | Pass |
| TC-11 | Incident timeline opened | Actions in order with actor and time | Incidents → TAG100003 baggage incident | Pass |
| TC-12 | High task passes due time | Overdue, supervisor notified | After `seed:reset` wait 1–2 min; flightops.supervisor@ bell | Pass |
| TC-13 | Escalated task resolved | No further escalation | Resolve it; no admin escalation after 30 min | Pass |
| TC-14 | Unpublished announcement requested publicly | Not returned | `GET /api/public/announcements` | Pass |
| TC-15 | Stale concurrent update | Conflict, newer data kept | Open the same flight in two browsers, save both → second gets the conflict message | Pass |
| TC-16 | Passenger with a journey on a delayed flight | Only that passenger alerted | Set AI 203 to Delayed; check passenger@ and another passenger | Pass |

"Pass" = verified by `npm run test:api` on 3 Nov 2026. Also check the screens by hand in the browser before the demo.

### Performance (NFR-1, NFR-2, NFR-3)

- `npm run measure` → p95 response time with 50 concurrent users (target ≤ 1 s) and event → notification time (target ≤ 5 s). It reports one Low-severity test baggage issue; run `npm run seed:reset` afterwards.
- NFR-2: browser DevTools → Network → reload the login page; first load should finish within 3 s.

| Check | Target | Measured |
| --- | --- | --- |
| API p95, 50 users (NFR-1) | ≤ 1000 ms | |
| First page load (NFR-2) | ≤ 3 s | |
| Event → notification (NFR-3) | ≤ 5 s | |

### Traceability (NFR-16)

| Requirement | Verified by |
| --- | --- |
| FR-1.1 – FR-1.7 (auth, roles, inactive users) | TC-01, TC-02, TC-03 |
| FR-2.1 – FR-2.7 (authorization, scope, fields) | TC-01, TC-04, TC-05 |
| FR-3.1 – FR-3.8 (operations, issues, transport, phased departments) | TC-04, TC-06, `test:api` Phase 8 checks |
| FR-4.1 – FR-4.6 (public portal, journeys) | TC-05, TC-14, TC-16 |
| FR-5.1 – FR-5.8 (events, notifications, tasks) | TC-06, TC-07, TC-08 |
| FR-6.1 – FR-6.6 (approvals) | TC-09, TC-10, `test:api` security check SEC-1 |
| FR-7.1 – FR-7.5 (incident timeline, audit) | TC-08, TC-11 |
| FR-8.1 – FR-8.5 (escalation) | TC-12, TC-13 |
| FR-9.1 – FR-9.6 (dashboards, reports, settings) | TC-03, admin overview check |
| NFR-1 – NFR-3 (performance) | `npm run measure`, DevTools |
| NFR-5 (concurrent updates) | TC-15 |
| NFR-6 (idempotent events) | TC-07 |
| NFR-8 – NFR-11 (security) | TC-01, TC-04, TC-05, `test:api` SEC/ID/ERR checks, `.env` not committed, CORS `CLIENT_ORIGIN` |

## Known limitations

- An operational write and its event are not one database transaction; a recovery job retries unprocessed events every 60 s (allowed by FR-5.7).
- The conflict check (NFR-5) compares versions just before saving; two saves in the same instant can still race.
- Notifications use 30-second polling, not WebSockets.
- Demonstration data only; no external airline feeds, email or SMS.
- No login rate limiting yet.

## Future work (SRS 5.6)

External flight and baggage feeds, email/SMS notifications, real-time WebSocket updates, analytics and exports, production hardening (monitoring, rate limiting, backups, load testing, HTTPS deployment).