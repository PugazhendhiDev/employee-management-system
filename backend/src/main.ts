import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { AppError } from "./utils/AppError.ts";

import { runAttendanceReconciliation } from './jobs/attendance-reconcile.job.ts';

import authRoute from "./routes/auth.routes.ts";
import departmentRoute from "./routes/department.routes.ts";
import employeeRoute from './routes/employee.routes.ts';
import leaveRoute from './routes/leave.routes.ts';
import attendanceRoute from './routes/attendance.routes.ts';
import dashboardRoute from './routes/dashboard.routes.ts';
import profileRoute from './routes/profile.routes.ts';
import shiftRoutes from './routes/shift.routes.ts';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(express.json())

const allowedOrigins: string[] = [
  'http://localhost:5173'
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(cookieParser());

const SWEEP_INTERVAL_MS = 15 * 60 * 1000;
setInterval(() => {
  runAttendanceReconciliation()
    .then((summary) => {
      console.log('Attendance reconciliation:', summary);
    })
    .catch((err) => {
      console.error('Attendance reconciliation failed:', err);
    });
}, SWEEP_INTERVAL_MS);

app.use("/auth", authRoute);
app.use("/departments", departmentRoute);
app.use('/employees', employeeRoute);
app.use('/leaves', leaveRoute);
app.use('/attendance', attendanceRoute);
app.use('/dashboard', dashboardRoute);
app.use("/profile", profileRoute)
app.use('/shifts', shiftRoutes);

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ message: err.message });
    return;
  }

  console.error('Unexpected Error:', err);
  res.status(500).json({ message: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`Server running on port: ${PORT}`)
});
