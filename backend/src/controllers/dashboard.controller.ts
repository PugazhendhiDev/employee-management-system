import type { Request, Response } from 'express';
import { Role } from '../generated/prisma/client.ts';
import { getBranchScope } from '../utils/tenantScope.ts';
import {
  getAdminDashboardStats,
  getUserDashboardStats,
} from '../services/dashboard.service.ts';

function isAdminRole(role: Role | undefined): boolean {
  return role === Role.OrgAdmin || role === Role.BranchAdmin;
}

export async function getDashboard(req: Request, res: Response): Promise<void> {
  const user = req.user!;

  if (isAdminRole(user.role)) {
    const requestedBranchId =
      typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const scope = getBranchScope(user, requestedBranchId);
    const data = await getAdminDashboardStats(scope);
    res.status(200).json(data);
    return;
  }

  const data = await getUserDashboardStats(user.userId);
  res.status(200).json(data);
}