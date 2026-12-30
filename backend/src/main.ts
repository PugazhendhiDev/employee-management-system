import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cors from "cors";
import cookieParser from "cookie-parser";
import { AppError } from "./utils/AppError.ts";

import { runAttendanceReconciliation } from "./jobs/attendance-reconcile.job.ts";

import authRoute from "./routes/auth.routes.ts";
import departmentRoute from "./routes/department.routes.ts";
import employeeRoute from "./routes/employee.routes.ts";
import leaveRoute from "./routes/leave.routes.ts";
import attendanceRoute from "./routes/attendance.routes.ts";
import dashboardRoute from "./routes/dashboard.routes.ts";
import profileRoute from "./routes/profile.routes.ts";
import shiftRoutes from "./routes/shift.routes.ts";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.set("trust proxy", 1);

app.use(helmet());
app.use(express.json({ limit: "1mb" }));

const allowedOrigins: string[] = [
  "http://localhost:5173",
];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later." },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts, please try again later." },
});

app.use(apiLimiter);

const SWEEP_INTERVAL_MS = 15 * 60 * 1000;
let isReconciling = false;
let isShuttingDown = false;

async function triggerReconciliation() {
  if (isReconciling || isShuttingDown) return;
  isReconciling = true;
  try {
    const summary = await runAttendanceReconciliation();
    console.log("Attendance reconciliation:", summary);
  } catch (err) {
    console.error("Attendance reconciliation failed:", err);
  } finally {
    isReconciling = false;
  }
}

app.use("/auth", authLimiter, authRoute);
app.use("/departments", departmentRoute);
app.use("/employees", employeeRoute);
app.use("/leaves", leaveRoute);
app.use("/attendance", attendanceRoute);
app.use("/dashboard", dashboardRoute);
app.use("/profile", profileRoute);
app.use("/shifts", shiftRoutes);

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ message: err.message });
    return;
  }

  console.error("Unexpected Error:", err);
  res.status(500).json({ message: "Internal server error." });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port: ${PORT}`);
  void triggerReconciliation();
});

const reconciliationTimer = setInterval(() => {
  void triggerReconciliation();
}, SWEEP_INTERVAL_MS);

function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);

  clearInterval(reconciliationTimer);

  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after grace period.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close((err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      console.error("Error closing HTTP server:", err);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));