import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.ts';
import { prisma } from '../lib/prisma.ts';
import { Role } from '../generated/prisma/client.ts';

export interface JwtUserPayload {
  userId: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string | null;
  branchId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
    }
  }
}

export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : undefined;

  const token = req.cookies?.token || bearerToken;

  if (!token) {
    next(new AppError('Access denied. No token provided.', 401));
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    next(new AppError('JWT_SECRET is not configured on the server.', 500));
    return;
  }

  try {
    const decoded = jwt.verify(token, secret);

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      !('userId' in decoded) ||
      !('role' in decoded)
    ) {
      next(new AppError('Invalid token payload.', 401));
      return;
    }

    const userId = String(decoded.userId);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        organizationId: true,
        branchId: true,
        organization: {
          select: { isActive: true },
        },
        branch: {
          select: { isActive: true },
        },
        employee: {
          select: { status: true },
        },
      },
    });

    if (!user) {
      next(new AppError('User account no longer exists.', 401));
      return;
    }

    if (!user.isActive || user.employee?.status === 'Inactive') {
      res.clearCookie('token');
      next(new AppError('Account has been deactivated.', 403));
      return;
    }

    if (user.role !== Role.PlatformAdmin) {
      if (!user.organizationId || !user.organization) {
        res.clearCookie('token');
        next(new AppError('Organization scope is missing.', 403));
        return;
      }
      if (!user.organization.isActive) {
        res.clearCookie('token');
        next(new AppError('Organization has been suspended.', 403));
        return;
      }
      if (
        user.role !== Role.OrgAdmin &&
        user.branch &&
        !user.branch.isActive
      ) {
        res.clearCookie('token');
        next(new AppError('Branch has been suspended. Contact your administrator.', 403));
        return;
      }
    }

    req.user = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      branchId: user.branchId,
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError('Invalid or expired token.', 401));
  }
}