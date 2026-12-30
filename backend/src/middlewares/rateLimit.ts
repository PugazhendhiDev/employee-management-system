import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError.ts";

function getIpKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? "");
}

function getNormalizedEmail(req: Request): string {
  const raw = req.body?.email;
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function getAuthenticatedUserId(req: Request): string | undefined {
  const authReq = req as Request & {
    user?: { userId?: string | number; id?: string | number };
  };
  const id = authReq.user?.userId ?? authReq.user?.id;
  return id !== undefined ? String(id) : undefined;
}

export const authFloodLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => getIpKey(req),
  message: { message: "Too many authentication requests from this network." },
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => !getNormalizedEmail(req),
  keyGenerator: (req) => `login:${getIpKey(req)}:${getNormalizedEmail(req)}`,
  message: { message: "Too many failed login attempts, please try again later." },
});

export const userApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = getAuthenticatedUserId(req);
    return userId ? `user:${userId}` : `ip:${getIpKey(req)}`;
  },
  message: { message: "Too many requests for this account. Slow down and retry." },
});

export function validateLoginPayload(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const email = getNormalizedEmail(req);
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return next(new AppError("Email and password are required.", 400));
  }

  req.body.email = email;
  next();
}