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
  skippedConflict: number;
}

const MINUTES_PER_DAY = 24 * 60;
const LATE_EXIT_GRACE_MINUTES = 120;

function isPrismaUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  );
}

function hasReachedMinutesAfterShiftEnd(
  localMinutes: number,
  endMinutes: number,
  startMinutes: number,
  graceMinutes: number
): boolean {
  const isOvernight = endMinutes <= startMinutes;

  if (!isOvernight) {
    return localMinutes >= endMinutes + graceMinutes;
  }
  
  const targetMinutes = (endMinutes + graceMinutes) % MINUTES_PER_DAY;
  const wrapped = endMinutes + graceMinutes >= MINUTES_PER_DAY;

  if (!wrapped) {
    return localMinutes >= targetMinutes && localMinutes < startMinutes;
  }

  return localMinutes >= targetMinutes || localMinutes < startMinutes;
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
  let skippedConflict = 0;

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

      try {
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
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          skippedConflict += 1;
        } else {
          throw err;
        }
      }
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
      const updated = await prisma.attendance.updateMany({
        where: {
          id: existing.id,
          isManualLock: false,
          checkOut: null,
          isAutoClosed: false,
        },
        data: {
          isAutoClosed: true,
          remarks: 'Missed check-out — requires admin verification (no exit punch recorded).',
        },
      });

      if (updated.count === 1) {
        missedCheckOutsFlagged += 1;
      } else {
        skippedConflict += 1;
      }
    }
  }

  return {
    absentCreated,
    missedCheckOutsFlagged,
    skippedLocked,
    skippedOnLeave,
    skippedConflict,
  };
}