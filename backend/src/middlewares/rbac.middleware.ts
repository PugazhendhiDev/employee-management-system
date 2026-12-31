import { Request, Response, NextFunction } from 'express';
import { Role } from '../generated/prisma/client.ts';
import { AppError } from '../utils/AppError.ts';

export function requireRoles(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Insufficient permissions for this action.', 403));
      return;
    }
    next();
  };
}

export function requireOrgScope(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError('Authentication required.', 401));
    return;
  }
  if (req.user.role === Role.PlatformAdmin) {
    next();
    return;
  }
  if (!req.user.organizationId) {
    next(new AppError('User is not assigned to an organization.', 403));
    return;
  }
  if (req.user.role === Role.BranchAdmin && !req.user.branchId) {
    next(new AppError('Branch admin is not assigned to a branch.', 403));
    return;
  }
  next();
}