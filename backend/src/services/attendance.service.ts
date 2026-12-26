import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import { AttendanceStatus } from '../generated/prisma/client.ts';

interface ManualAttendanceInput {
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: AttendanceStatus;
}

function getNormalizedDate(dateStr?: string): Date {
  const target = dateStr ? new Date(dateStr) : new Date();
  if (isNaN(target.getTime())) {
    throw new AppError('Invalid date format.', 400);
  }
  const yyyy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
}

export async function getAllAttendance(date?: string) {
  const normalizedDate = date ? getNormalizedDate(date) : undefined;

  return prisma.attendance.findMany({
    where: normalizedDate ? { date: normalizedDate } : undefined,
    orderBy: [{ date: 'desc' }, { checkIn: 'desc' }],
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          designation: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function getAttendanceByUserId(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  return prisma.attendance.findMany({
    where: { employeeId: employee.id },
    orderBy: { date: 'desc' },
  });
}

export async function checkInEmployee(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  if (employee.status === 'Inactive') {
    throw new AppError('Inactive employees cannot check in.', 403);
  }

  const today = getNormalizedDate();
  const now = new Date();

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_date: {
        employeeId: employee.id,
        date: today,
      },
    },
  });

  if (existing) {
    throw new AppError('You have already checked in today.', 400);
  }

  return prisma.attendance.create({
    data: {
      date: today,
      checkIn: now,
      status: 'Present',
      employeeId: employee.id,
    },
  });
}

export async function checkOutEmployee(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  const today = getNormalizedDate();
  const now = new Date();

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_date: {
        employeeId: employee.id,
        date: today,
      },
    },
  });

  if (!existing) {
    throw new AppError('No check-in record found for today.', 400);
  }

  if (existing.checkOut) {
    throw new AppError('You have already checked out today.', 400);
  }

  return prisma.attendance.update({
    where: { id: existing.id },
    data: {
      checkOut: now,
    },
  });
}

export async function upsertManualAttendance(data: ManualAttendanceInput) {
  const employee = await prisma.employee.findUnique({
    where: { id: data.employeeId },
  });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  const normalizedDate = getNormalizedDate(data.date);

  return prisma.attendance.upsert({
    where: {
      employeeId_date: {
        employeeId: data.employeeId,
        date: normalizedDate,
      },
    },
    update: {
      checkIn: data.checkIn ? new Date(data.checkIn) : undefined,
      checkOut: data.checkOut ? new Date(data.checkOut) : undefined,
      status: data.status,
    },
    create: {
      employeeId: data.employeeId,
      date: normalizedDate,
      checkIn: data.checkIn ? new Date(data.checkIn) : undefined,
      checkOut: data.checkOut ? new Date(data.checkOut) : undefined,
      status: data.status,
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          designation: true,
        },
      },
    },
  });
}
