import type { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { LeaveStatus, Role } from '../generated/prisma/client.ts';
import { getBranchScope } from '../utils/tenantScope.ts';
import {
  getAllLeaves,
  getLeavesByUserId,
  applyLeave,
  updateLeaveStatus,
  cancelLeave,
} from '../services/leave.service.ts';

function isAdminRole(role: Role | undefined): boolean {
  return role === Role.OrgAdmin || role === Role.BranchAdmin;
}

export async function getLeaves(req: Request, res: Response): Promise<void> {
  const user = req.user!;
  const statusParam = req.query.status as LeaveStatus | undefined;

  if (isAdminRole(user.role)) {
    const requestedBranchId =
      typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
    const scope = getBranchScope(user, requestedBranchId);
    const leaves = await getAllLeaves(scope, statusParam);
    res.status(200).json({ leaves });
    return;
  }

  const leaves = await getLeavesByUserId(user.userId);
  res.status(200).json({ leaves });
}

export async function createLeaveRequest(req: Request, res: Response): Promise<void> {
  const { type, startDate, endDate, reason } = req.body;

  if (!type?.trim() || !startDate || !endDate || !reason?.trim()) {
    throw new AppError('Leave type, start date, end date, and reason are required.', 400);
  }

  const leave = await applyLeave(req.user!.userId, {
    type,
    startDate,
    endDate,
    reason,
  });

  res.status(201).json({ leave });
}

export async function changeLeaveStatus(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const user = req.user!;
  const requestedBranchId =
    typeof req.body?.branchId === 'string' ? req.body.branchId : undefined;
  const scope = getBranchScope(user, requestedBranchId);
  const { status } = req.body;

  if (status !== 'Approved' && status !== 'Rejected') {
    throw new AppError('Status must be either Approved or Rejected.', 400);
  }

  const leave = await updateLeaveStatus(scope, req.params.id, status);
  res.status(200).json({
    message: `Leave request ${status.toLowerCase()} successfully.`,
    leave,
  });
}

export async function deleteLeaveRequest(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  await cancelLeave(req.params.id, req.user!.userId);
  res.status(200).json({ message: 'Leave request cancelled successfully.' });
}