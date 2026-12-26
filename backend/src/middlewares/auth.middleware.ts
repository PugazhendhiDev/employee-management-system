import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.ts';

export interface JwtUserPayload {
  userId: string;
  name: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
    }
  }
}

export function verifyToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : undefined;

  const token = req.cookies?.token || bearerToken;

  if (!token) {
    throw new AppError('Access denied. No token provided.', 401);
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500);
  }

  try {
    const decoded = jwt.verify(token, secret);

    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      'userId' in decoded &&
      'name' in decoded &&
      'email' in decoded &&
      'role' in decoded
    ) {
      req.user = {
        userId: String(decoded.userId),
        name: String(decoded.name),
        email: String(decoded.email),
        role: String(decoded.role),
      };
      next();
      return;
    }

    throw new AppError('Invalid token payload.', 401);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('Invalid or expired token.', 401);
  }
}