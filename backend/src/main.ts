import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import cors from "cors";
import cookieParser from "cookie-parser";
import { AppError } from "./utils/AppError.ts";
import { prisma } from "./lib/prisma.ts";
import { verifyToken } from "./middlewares/auth.middleware.ts";
import { authFloodLimiter, userApiLimiter } from "./middlewares/rateLimit.ts";

import { runAttendanceReconciliation } from "./jobs/attendance-reconcile.job.ts";

import authRoute from "./routes/auth.routes.ts";
import departmentRoute from "./routes/department.routes.ts";
import employeeRoute from "./routes/employee.routes.ts";
import leaveRoute from "./routes/leave.routes.ts";
import attendanceRoute from "./routes/attendance.routes.ts";
import dashboardRoute from "./routes/dashboard.routes.ts";
import profileRoute from "./routes/profile.routes.ts";
import shiftRoutes from "./routes/shift.routes.ts";
import platformRoutes from "./routes/platform.routes.ts";
import branchRoute from "./routes/branch.routes.ts";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.set("trust proxy", 1);

app.use(helmet());
app.use(express.json({ limit: "1mb" }));

const allowedOrigins: string[] =
  process.env.ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()) ?? [];

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  })
);

app.use(cookieParser());

function getIpKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? "");
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => getIpKey(req),
  message: { message: "Too many requests, please try again later." },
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

app.use("/auth", authFloodLimiter, authRoute);

const protectedApi = express.Router();
protectedApi.use(verifyToken, userApiLimiter);

protectedApi.use("/branches", branchRoute);
protectedApi.use("/platform", platformRoutes);
protectedApi.use("/departments", departmentRoute);
protectedApi.use("/employees", employeeRoute);
protectedApi.use("/leaves", leaveRoute);
protectedApi.use("/attendance", attendanceRoute);
protectedApi.use("/dashboard", dashboardRoute);
protectedApi.use("/profile", profileRoute);
protectedApi.use("/shifts", shiftRoutes);

app.use(protectedApi);

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ message: err.message });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2025"
  ) {
    res.status(404).json({ message: "Requested resource not found." });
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

  server.close(async (err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      console.error("Error closing HTTP server:", err);
      process.exit(1);
    }
    try {
      await prisma.$disconnect();
      process.exit(0);
    } catch (disconnectErr) {
      console.error("Error disconnecting Prisma:", disconnectErr);
      process.exit(1);
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));