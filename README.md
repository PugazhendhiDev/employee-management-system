# Employee Management System (EMS)

A full-stack, role-based Employee Management System for managing company departments, employees, attendance, and leave requests.

## Architecture & Stack

| Part | Location | Stack |
| :--- | :--- | :--- |
| **Backend** | `backend/` | Express 5 + TypeScript, Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`) with PostgreSQL, JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, CORS, `dotenv` |
| **Frontend** | `frontend/` | React 19 + TypeScript + Vite 8, React Router 7, Axios, Tailwind CSS 4, `react-toastify`, linted with `oxlint` |

### Backend Structure
- **Layering:** `routes` → `controllers` → `services` → Prisma
- **Auth & RBAC:** `src/middlewares/auth.middleware.ts` (JWT verification) and `src/middlewares/role.middleware.ts` (`Admin` / `User` authorization)
- **Errors:** Custom `AppError` and central error handler in `src/main.ts`
- **Session Handling:** `httpOnly` token cookie (or `Bearer` header), 7-day expiry, tracking `lastLogin` and `lastLogout` on the `users` table

### Frontend Structure (`frontend/src/`)
- `App.tsx` checks `/auth/verify` on load and renders role-aware routes
- Sign-in form: `auth/SigninForm.tsx`
- Shared layout: `MainLayout`, `Header`, and `Sidebar` with separate navigation for `Admin` and `User`
- Pages:
  - `pages/admin/`: Dashboard, Employees, Departments, Attendance, Leaves
  - `pages/user/`: Dashboard, My Attendance, My Leaves
- Axios is configured with `withCredentials: true` and `VITE_API_URL` (defaults to `http://localhost:4000`)

## Data Model (`backend/prisma/schema.prisma`)

Five models with enums for `Role` (`Admin` / `User`), `EmployeeStatus`, `AttendanceStatus` (`Present` / `Absent` / `Late` / `HalfDay`), and `LeaveStatus` (`Pending` / `Approved` / `Rejected`):

- **User** — credentials, role, login/logout timestamps, optional 1:1 link to an `Employee`
- **Department** — unique name, description, one-to-many relation to `Employee`
- **Employee** — name, email, phone, designation, salary, joining date, status, department, optional user account
- **Attendance** — date, check-in/check-out timestamps, status; unique per `(employeeId, date)`
- **Leave** — type, start/end dates, reason, status, employee

The generated Prisma client is committed under `backend/src/generated/prisma/`, and `backend/prisma/seed.ts` creates an initial admin account (`admin@company.com` / `Admin@123`).

## API Endpoints (`backend/src/main.ts`, default port `4000`)

- `/auth` — signup, signin, logout, verify
- `/departments` — list (authenticated); create, update, delete (`Admin`)
- `/employees` — full CRUD (`Admin` only)
- `/attendance` — list, check-in/check-out (`User`), manual attendance upsert (`Admin`)
- `/leaves` — list, apply & cancel pending request (`User`), approve/reject status change (`Admin`)
- `/dashboard` — role-specific stats (org-wide counts and recent activity for `Admin`; personal attendance and leave summary for `User`)

## Running Locally

### Prerequisites
- PostgreSQL running and reachable
- `backend/.env` configured with `DATABASE_URL` and `JWT_SECRET` (CORS currently allows `http://localhost:5173`)
- Optional `frontend/.env` with `VITE_API_URL` if not using `http://localhost:4000`

### Start the Apps
```bash
# Backend
cd backend
npm run dev