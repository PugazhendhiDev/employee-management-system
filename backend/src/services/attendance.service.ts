import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import type { AttendanceStatus } from '../generated/prisma/client.ts';
import {
  DEFAULT_SHIFT_POLICY,
  assertCheckInAllowed,
  evaluateCheckInStatus,
  evaluateCheckOutStatus,
  getDateKeyInZone,
  resolveShiftPolicy,
  toUtcDateOnly,
} from '../utils/shift-policy.ts';

export interface TenantScope {
  organizationId: string;
  branchId?: string;
}

export interface ManualAttendanceInput {
  employeeId: string;
  date: string;
  checkIn?: Date | string;
  checkOut?: Date | string;
  status: AttendanceStatus;
  lockStatus?: boolean;
  isManualLock?: boolean;
  isAutoClosed?: boolean;
  remarks?: string | null;
}

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function assertValidDateKey(dateStr: string): void {
  if (!DATE_KEY_REGEX.test(dateStr)) {
    throw new AppError('Invalid date format. Expected YYYY-MM-DD.', 400);
  }
  const parsed = toUtcDateOnly(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Invalid date value.', 400);
  }
}

async function getEmployeeWithShiftByUserId(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    include: { shift: true },
  });
  if (!employee) throw new AppError('Employee profile not found.', 404);
  if (employee.status === 'Inactive') {
    throw new AppError('Inactive employees cannot clock in.', 403);
  }
  return employee;
}

function toDateOrUndefined(value?: Date | string): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export async function getAllAttendance(scope: TenantScope, date?: string) {
  if (date) assertValidDateKey(date);
  const normalizedDate = date ? toUtcDateOnly(date) : undefined;

  return prisma.attendance.findMany({
    where: {
      ...(normalizedDate ? { date: normalizedDate } : {}),
      employee: {
        organizationId: scope.organizationId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
    },
    orderBy: [{ date: 'desc' }, { checkIn: 'desc' }],
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          designation: true,
          timezone: true,
          branchId: true,
          organizationId: true,
          shift: {
            select: {
              id: true,
              name: true,
              timeZone: true,
              startMinutes: true,
              graceMinutes: true,
              endMinutes: true,
              halfDayHours: true,
            },
          },
          department: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function getAttendanceByUserId(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    include: { shift: true },
  });
  if (!employee) throw new AppError('Employee profile not found.', 404);

  return prisma.attendance.findMany({
    where: {
      employeeId: employee.id,
      employee: { organizationId: employee.organizationId },
    },
    orderBy: { date: 'desc' },
  });
}

export async function checkInEmployee(userId: string, now: Date = new Date()) {
  const employee = await getEmployeeWithShiftByUserId(userId);
  const policy = resolveShiftPolicy(employee);

  assertCheckInAllowed(now, policy);

  const businessDate = toUtcDateOnly(getDateKeyInZone(now, policy.timeZone));

  return prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: businessDate } },
    });

    if (existing?.checkIn) {
      throw new AppError('You have already checked in for your current shift.', 400);
    }
    if (existing?.checkOut && now.getTime() > existing.checkOut.getTime()) {
      throw new AppError(
        'Cannot check in after an existing check-out time. Contact an admin.',
        400
      );
    }

    const computedStatus = evaluateCheckInStatus(now, policy);

    if (existing) {
      return tx.attendance.update({
        where: { id: existing.id },
        data: {
          checkIn: now,
          status: existing.isManualLock ? existing.status : computedStatus,
          isAutoClosed: existing.isManualLock ? existing.isAutoClosed : false,
          remarks: existing.isManualLock ? existing.remarks : null,
        },
      });
    }

    return tx.attendance.create({
      data: {
        employeeId: employee.id,
        date: businessDate,
        checkIn: now,
        status: computedStatus,
        isManualLock: false,
        isAutoClosed: false,
        remarks: null,
      },
    });
  });
}

export async function checkOutEmployee(userId: string, now: Date = new Date()) {
  const employee = await getEmployeeWithShiftByUserId(userId);
  const policy = resolveShiftPolicy(employee);
  const businessDate = toUtcDateOnly(getDateKeyInZone(now, policy.timeZone));

  return prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: businessDate } },
    });

    if (!existing?.checkIn) {
      throw new AppError('Check-in is required before checking out.', 400);
    }
    if (existing.checkOut) {
      throw new AppError('You have already checked out for your current shift.', 400);
    }
    if (now.getTime() < existing.checkIn.getTime()) {
      throw new AppError('Check-out cannot be earlier than check-in.', 400);
    }

    const nextStatus = existing.isManualLock
      ? existing.status
      : evaluateCheckOutStatus(existing.checkIn, now, existing.status, policy);

    return tx.attendance.update({
      where: { id: existing.id },
      data: {
        checkOut: now,
        status: nextStatus,
        isAutoClosed: false,
        remarks: null,
      },
    });
  });
}

export async function upsertManualAttendance(
  scope: TenantScope,
  input: ManualAttendanceInput,
  now: Date = new Date()
) {
  assertValidDateKey(input.date);

  const employee = await prisma.employee.findFirst({
    where: {
      id: input.employeeId,
      organizationId: scope.organizationId,
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
    },
    include: { shift: true },
  });
  if (!employee) throw new AppError('Employee not found.', 404);

  const policy = resolveShiftPolicy(employee);
  const todayKey = getDateKeyInZone(now, policy.timeZone || DEFAULT_SHIFT_POLICY.timeZone);
  const targetDate = toUtcDateOnly(input.date);
  const todayDate = toUtcDateOnly(todayKey);

  if (targetDate.getTime() > todayDate.getTime()) {
    throw new AppError('Future dates are not allowed for attendance.', 400);
  }

  const checkInDate = toDateOrUndefined(input.checkIn);
  const checkOutDate = toDateOrUndefined(input.checkOut);

  if (input.checkIn && !checkInDate) {
    throw new AppError('Invalid checkIn timestamp.', 400);
  }
  if (input.checkOut && !checkOutDate) {
    throw new AppError('Invalid checkOut timestamp.', 400);
  }

  const resolvedLock = Boolean(input.isManualLock ?? input.lockStatus ?? false);
  const resolvedAutoClosed = input.isAutoClosed ?? false;
  const trimmedRemarks =
    typeof input.remarks === 'string' ? input.remarks.trim() : input.remarks;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: targetDate } },
    });

    const effectiveCheckIn = checkInDate ?? existing?.checkIn ?? null;
    const effectiveCheckOut = checkOutDate ?? existing?.checkOut ?? null;

    if (effectiveCheckOut && !effectiveCheckIn) {
      throw new AppError('Cannot set check-out without a check-in.', 400);
    }
    if (
      effectiveCheckIn &&
      effectiveCheckOut &&
      effectiveCheckOut.getTime() < effectiveCheckIn.getTime()
    ) {
      throw new AppError('checkOut cannot be earlier than checkIn.', 400);
    }

    const resolvedRemarks =
      trimmedRemarks !== undefined && trimmedRemarks !== null && trimmedRemarks !== ''
        ? trimmedRemarks
        : input.remarks === undefined && existing?.remarks
          ? existing.remarks
          : resolvedLock
            ? 'Manually verified and locked by admin.'
            : null;

    return tx.attendance.upsert({
      where: { employeeId_date: { employeeId: employee.id, date: targetDate } },
      update: {
        ...(checkInDate ? { checkIn: checkInDate } : {}),
        ...(checkOutDate ? { checkOut: checkOutDate } : {}),
        status: input.status,
        isManualLock: resolvedLock,
        isAutoClosed: resolvedAutoClosed,
        remarks: resolvedRemarks,
      },
      create: {
        employeeId: employee.id,
        date: targetDate,
        checkIn: checkInDate ?? null,
        checkOut: checkOutDate ?? null,
        status: input.status,
        isManualLock: resolvedLock,
        isAutoClosed: resolvedAutoClosed,
        remarks: resolvedRemarks,
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            timezone: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    });
  });
}