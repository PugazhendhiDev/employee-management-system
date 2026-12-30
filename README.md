# Employee Management System (EMS)

A full-stack, role-based Employee Management System for managing company departments, employees, attendance, and leave requests.

This system provides a centralized platform for managing employee data, tracking attendance, and handling leave applications. It is designed for companies looking to streamline HR operations with features for both administrators and regular employees.

## Tech Stack

### Backend
- **Framework:** Express 5
- **Language:** TypeScript
- **Database:** PostgreSQL with Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`)
- **Authentication:** JWT (`jsonwebtoken`)
- **Security:** `bcryptjs`
- **Utilities:** `cookie-parser`, `cors`, `dotenv`

### Frontend
- **Framework:** React 19
- **Language:** TypeScript
- **Build Tool:** Vite 8
- **Routing:** React Router 7
- **HTTP Client:** Axios
- **Styling:** Tailwind CSS 4
- **Notifications:** `react-toastify`
- **Linting:** `oxlint`

## Quick Start

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Project Structure

```
.
├── backend/
│ ├── dist/
│ ├── prisma/
│ ├── src/
│ │ ├── controllers/
│ │ ├── generated/
│ │ ├── jobs/
│ │ ├── lib/
│ │ ├── middlewares/
│ │ ├── routes/
│ │ └── utils/
│ ├── .env
│ ├── package.json
│ └── tsconfig.json
├── frontend/
│ ├── public/
│ ├── src/
│ │ ├── api/
│ │ ├── auth/
│ │ ├── assets/
│ │ ├── components/
│ │ ├── pages/
│ │ ├── types/
│ │ └── utils/
│ ├── .env
│ ├── index.html
│ ├── package.json
│ ├── tsconfig.json
│ ├── tsconfig.app.json
│ ├── tsconfig.node.json
│ └── vite.config.ts
├── .gitignore
└── README.md
```

## Key Concepts

### Role-Based Access Control (RBAC)
The system enforces role-based access control to differentiate between `Admin` and `User` functionalities. This is managed by middleware located in `backend/src/middlewares/role.middleware.ts`.

### Authentication and Authorization
User authentication is handled using JSON Web Tokens (JWT). Token verification and user session management are implemented in `backend/src/middlewares/auth.middleware.ts`. The frontend verifies the user's session on load via `/auth/verify` (see `frontend/src/App.tsx`).

### Data Modeling
The core data structures are defined in `backend/prisma/schema.prisma`. Key models include `User`, `Department`, `Employee`, `Attendance`, and `Leave`, with enums for statuses and roles.

### API Structure
The backend API is organized by resource, with routes defined in `backend/src/routes/`. For example, employee-related endpoints are in `backend/src/routes/employee.routes.ts`, and authentication routes are in `backend/src/routes/auth.routes.ts`.

### Frontend Routing and Layout
The frontend uses React Router for navigation. A `MainLayout` component (`frontend/src/components/layout/MainLayout.tsx`) provides a consistent structure with a `Header` and `Sidebar`, adapting navigation based on the user's role. Role-aware routes are handled in `frontend/src/App.tsx`.

## License

This project is licensed under the [MIT License](LICENSE).

Copyright (c) 2026 Pugazhendhi D