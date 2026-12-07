# Group Assignment App

React (Vite) frontend + Node.js (Express) backend + Supabase (Postgres, Auth, Storage, Realtime).

## Run

```bash
npm run install:all
cp backend/.env.example backend/.env       # fill in Supabase keys
cp frontend/.env.example frontend/.env     # fill in Supabase keys
npm run dev
```

Frontend: http://localhost:5173  |  Backend: http://localhost:5000/api/health

## Where to code

Each feature has the same name on both sides, so one member can own one feature end to end.

| Feature | Frontend (`frontend/src/features/`) | Backend (`backend/src/`) |
|---|---|---|
| auth | `auth/LoginPage.jsx`, `RegisterPage.jsx` | `routes/auth.routes.js`, `controllers/auth.controller.js`, `services/auth.service.js` |
| assignments | `assignments/*Page.jsx` | `assignments.routes.js`, `.controller.js`, `.service.js` |
| submodules (subchats) | `submodules/SubmoduleChatPage.jsx` | `submodules.*` |
| tasks and progress | `tasks/TaskBoard.jsx` | `tasks.*` |
| submission requirements | `submissions/SubmissionChecklist.jsx` | `submissions.*` |
| notifications | `notifications/NotificationBell.jsx` | `notifications.*`, `jobs/deadlineReminder.js` |

Shared code: `frontend/src/shared/` (api helper, Supabase client, Navbar, auth). Database tables: `backend/database/schema.sql`.

Request flow: React page -> `api()` in `shared/api.js` -> backend route -> controller -> service -> Supabase.
