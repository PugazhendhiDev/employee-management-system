import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { AttendanceStatus } from '../generated/prisma/client.ts';
import {
  getAllAttendance,
  getAttendanceByUserId,
  checkInEmployee,
  checkOutEmployee,
  upsertManualAttendance,
} from '../services/attendance.service.ts';

const validStatuses: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'HalfDay'];

export async function getAttendance(req: Request, res: Response): Promise<void> {
  if (req.user?.role === 'Admin') {
    const dateParam = req.query.date as string | undefined;
    const records = await getAllAttendance(dateParam);
    res.status(200).json({ attendance: records });
    return;
  }

  const records = await getAttendanceByUserId(req.user!.userId);
  res.status(200).json({ attendance: records });
}

export async function clockIn(req: Request, res: Response): Promise<void> {
  const record = await checkInEmployee(req.user!.userId);
  res.status(201).json({
    message: 'Checked in successfully.',
    attendance: record,
  });
}

export async function clockOut(req: Request, res: Response): Promise<void> {
  const record = await checkOutEmployee(req.user!.userId);
  res.status(200).json({
    message: 'Checked out successfully.',
    attendance: record,
  });
}

export async function markAttendance(req: Request, res: Response): Promise<void> {
  const {
    employeeId,
    date,
    checkIn,
    checkOut,
    status,
    lockStatus,
    isManualLock,
    remarks,
  } = req.body;

  if (!employeeId || !date || !status) {
    throw new AppError('Employee ID, date, and status are required.', 400);
  }

  if (!validStatuses.includes(status)) {
    throw new AppError(
      'Status must be one of Present, Absent, Late, or HalfDay.',
      400
    );
  }

  const now = new Date();
  const todayUtcStr = now.toISOString().slice(0, 10);
  const requestedDateStr = String(date).slice(0, 10);

  if (requestedDateStr !== todayUtcStr) {
    throw new AppError('Manual attendance overrides are only allowed for today.', 400);
  }

  const parsedCheckIn = checkIn ? new Date(checkIn) : undefined;
  const parsedCheckOut = checkOut ? new Date(checkOut) : undefined;

  if (parsedCheckIn && Number.isNaN(parsedCheckIn.getTime())) {
    throw new AppError('Invalid check-in timestamp.', 400);
  }

  if (parsedCheckOut && Number.isNaN(parsedCheckOut.getTime())) {
    throw new AppError('Invalid check-out timestamp.', 400);
  }

  if (parsedCheckIn && parsedCheckIn > now) {
    throw new AppError('Check-in time cannot be in the future.', 400);
  }

  if (parsedCheckOut && parsedCheckOut > now) {
    throw new AppError('Check-out time cannot be in the future.', 400);
  }

  const normalizedRemarks =
    typeof remarks === 'string'
      ? remarks.trim() || null
      : remarks === null
        ? null
        : undefined;

  const record = await upsertManualAttendance({
    employeeId,
    date: requestedDateStr,
    checkIn: parsedCheckIn,
    checkOut: parsedCheckOut,
    status,
    isManualLock: Boolean(lockStatus ?? isManualLock),
    remarks: normalizedRemarks,
  });

  res.status(200).json({
    message: 'Attendance updated successfully.',
    attendance: record,
  });
}