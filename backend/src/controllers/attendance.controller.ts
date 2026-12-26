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
  const { employeeId, date, checkIn, checkOut, status } = req.body;

  if (!employeeId || !date || !status) {
    throw new AppError('Employee ID, date, and status are required.', 400);
  }

  if (!validStatuses.includes(status)) {
    throw new AppError(
      'Status must be one of Present, Absent, Late, or HalfDay.',
      400
    );
  }

  const record = await upsertManualAttendance({
    employeeId,
    date,
    checkIn,
    checkOut,
    status,
  });

  res.status(200).json({
    message: 'Attendance updated successfully.',
    attendance: record,
  });
}
