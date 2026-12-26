import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { LeaveStatus } from '../generated/prisma/client.ts';
import {
  getAllLeaves,
  getLeavesByUserId,
  applyLeave,
  updateLeaveStatus,
  cancelLeave,
} from '../services/leave.service.ts';

export async function getLeaves(req: Request, res: Response): Promise<void> {
  const statusParam = req.query.status as LeaveStatus | undefined;

  if (req.user?.role === 'Admin') {
    const leaves = await getAllLeaves(statusParam);
    res.status(200).json({ leaves });
    return;
  }

  const leaves = await getLeavesByUserId(req.user!.userId);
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
  const { status } = req.body;

  if (status !== 'Approved' && status !== 'Rejected') {
    throw new AppError('Status must be either Approved or Rejected.', 400);
  }

  const leave = await updateLeaveStatus(req.params.id, status);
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
