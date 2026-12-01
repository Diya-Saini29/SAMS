# SAMS Frontend

React 18 + Vite + Tailwind CSS frontend for SAMS (Smart Airport Management System).
The full project guide — setup, demo logins, features, API and testing — is in `../README.md`.

## Run

```powershell
npm install
copy .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

The backend (`backend original/backend`, `npm run dev`) must be running.

## How it talks to the backend

- All API calls are in `src/lib/api.js` (axios). The JWT from login is stored in `localStorage` and sent as `Authorization: Bearer <token>`.
- `src/context/AuthContext.jsx` keeps the signed-in user and their permission matrix from `GET /api/auth/me`; `can(resource, action)` hides buttons and pages the user may not use. The backend still checks every request.
- `src/pages/Workspace.jsx` sends each user to their dashboard (`src/pages/dashboards/`) by role and department.
- Sensitive changes come back as `202 { pending: true }` ("sent for approval"); edit conflicts as `409 { conflict: true }`.