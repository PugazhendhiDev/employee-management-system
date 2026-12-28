import { prisma } from '../lib/prisma.ts';
import {
  getDateKeyInZone,
  getMinutesOfDayInZone,
  resolveShiftPolicy,
  toUtcDateOnly,
} from '../utils/shift-policy.ts';

export interface ReconcileSummary {
  absentCreated: number;
  missedCheckOutsFlagged: number;
  skippedLocked: number;
  skippedOnLeave: number;
}

const MINUTES_PER_DAY = 24 * 60;
const LATE_EXIT_GRACE_MINUTES = 120;

function hasReachedMinutesAfterShiftEnd(
  localMinutes: number,
  endMinutes: number,
  startMinutes: number,
  graceMinutes: number
): boolean {
  const isOvernight = endMinutes <= startMinutes;
  const targetMinutes = (endMinutes + graceMinutes) % MINUTES_PER_DAY;

  if (!isOvernight) {
    return localMinutes >= endMinutes + graceMinutes;
  }
  
  if (targetMinutes < startMinutes) {
    return localMinutes >= targetMinutes && localMinutes < startMinutes;
  }

  return false;
}

export async function runAttendanceReconciliation(
  now: Date = new Date()
): Promise<ReconcileSummary> {
  const employees = await prisma.employee.findMany({
    where: { status: 'Active' },
    include: { shift: true },
  });

  let absentCreated = 0;
  let missedCheckOutsFlagged = 0;
  let skippedLocked = 0;
  let skippedOnLeave = 0;

  for (const employee of employees) {
    const policy = resolveShiftPolicy(employee);
    const localMinutes = getMinutesOfDayInZone(now, policy.timeZone);

    if (
      !hasReachedMinutesAfterShiftEnd(
        localMinutes,
        policy.endMinutes,
        policy.startMinutes,
        0
      )
    ) {
      continue;
    }

    const businessDate = toUtcDateOnly(getDateKeyInZone(now, policy.timeZone));
    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: businessDate } },
    });

    if (existing?.isManualLock) {
      skippedLocked += 1;
      continue;
    }

    if (!existing) {
      const approvedLeave = await prisma.leave.findFirst({
        where: {
          employeeId: employee.id,
          status: 'Approved',
          startDate: { lte: businessDate },
          endDate: { gte: businessDate },
        },
      });

      if (approvedLeave) {
        skippedOnLeave += 1;
        continue;
      }

      await prisma.attendance.create({
        data: {
          employeeId: employee.id,
          date: businessDate,
          status: 'Absent',
          isManualLock: false,
          isAutoClosed: true,
          remarks: 'No check-in recorded before shift end; marked Absent by system.',
        },
      });
      absentCreated += 1;
      continue;
    }

    const reachedGraceWindow = hasReachedMinutesAfterShiftEnd(
      localMinutes,
      policy.endMinutes,
      policy.startMinutes,
      LATE_EXIT_GRACE_MINUTES
    );

    if (
      existing.checkIn &&
      !existing.checkOut &&
      !existing.isAutoClosed &&
      reachedGraceWindow
    ) {
      await prisma.attendance.update({
        where: { id: existing.id },
        data: {
          isAutoClosed: true,
          remarks: 'Missed check-out — requires admin verification (no exit punch recorded).',
        },
      });
      missedCheckOutsFlagged += 1;
    }
  }

  return {
    absentCreated,
    missedCheckOutsFlagged,
    skippedLocked,
    skippedOnLeave,
  };
}