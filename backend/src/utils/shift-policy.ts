import { AppError } from './AppError.ts';
import type { AttendanceStatus } from '../generated/prisma/client.ts';

export interface ShiftPolicy {
  timeZone: string;
  startMinutes: number;
  graceMinutes: number;
  endMinutes: number;
  earlyCheckInMinutes: number;
  absentUnderHours: number;
  halfDayHours: number;
}

export const DEFAULT_SHIFT_POLICY: ShiftPolicy = {
  timeZone: 'Asia/Kolkata',
  startMinutes: 9 * 60,
  graceMinutes: 15,
  endMinutes: 17 * 60,
  earlyCheckInMinutes: 120,
  absentUnderHours: 1,
  halfDayHours: 4,
};

export function assertValidTimeZone(tz: string): string {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return tz;
  } catch {
    throw new AppError(`Invalid IANA timezone: ${tz}`, 400);
  }
}

export function resolveShiftPolicy(employee: {
  timezone?: string | null;
  shift?: {
    timeZone: string;
    startMinutes: number;
    graceMinutes: number;
    endMinutes: number;
    halfDayHours: unknown;
  } | null;
}): ShiftPolicy {
  const candidate =
    employee.shift?.timeZone || employee.timezone || DEFAULT_SHIFT_POLICY.timeZone;

  let timeZone = DEFAULT_SHIFT_POLICY.timeZone;
  try {
    timeZone = assertValidTimeZone(candidate);
  } catch {
    timeZone = DEFAULT_SHIFT_POLICY.timeZone;
  }

  const parsedHalfDay =
    employee.shift?.halfDayHours !== undefined && employee.shift?.halfDayHours !== null
      ? Number(employee.shift.halfDayHours)
      : DEFAULT_SHIFT_POLICY.halfDayHours;

  return {
    timeZone,
    startMinutes: employee.shift?.startMinutes ?? DEFAULT_SHIFT_POLICY.startMinutes,
    graceMinutes: employee.shift?.graceMinutes ?? DEFAULT_SHIFT_POLICY.graceMinutes,
    endMinutes: employee.shift?.endMinutes ?? DEFAULT_SHIFT_POLICY.endMinutes,
    earlyCheckInMinutes: DEFAULT_SHIFT_POLICY.earlyCheckInMinutes,
    absentUnderHours: DEFAULT_SHIFT_POLICY.absentUnderHours,
    halfDayHours: Number.isFinite(parsedHalfDay) && parsedHalfDay > 0
      ? parsedHalfDay
      : DEFAULT_SHIFT_POLICY.halfDayHours,
  };
}

export function getDateKeyInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function toUtcDateOnly(dateKey: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new AppError('Invalid date format. Expected YYYY-MM-DD.', 400);
  }
  const parsed = new Date(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Invalid calendar date.', 400);
  }
  return parsed;
}

export function getMinutesOfDayInZone(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return (hour % 24) * 60 + minute;
}

export function assertCheckInAllowed(checkInUtc: Date, policy: ShiftPolicy): void {
  const localMinutes = getMinutesOfDayInZone(checkInUtc, policy.timeZone);
  const earliestAllowed = policy.startMinutes - policy.earlyCheckInMinutes;
  if (localMinutes < earliestAllowed) {
    throw new AppError(
      `Check-in opens ${policy.earlyCheckInMinutes / 60}h before shift start (${policy.timeZone}).`,
      400
    );
  }
}

export function evaluateCheckInStatus(
  checkInUtc: Date,
  policy: ShiftPolicy
): AttendanceStatus {
  const localMinutes = getMinutesOfDayInZone(checkInUtc, policy.timeZone);
  return localMinutes > policy.startMinutes + policy.graceMinutes ? 'Late' : 'Present';
}

export function evaluateCheckOutStatus(
  checkInUtc: Date,
  checkOutUtc: Date,
  currentStatus: AttendanceStatus,
  policy: ShiftPolicy
): AttendanceStatus {
  const workedHours = Math.max(
    0,
    (checkOutUtc.getTime() - checkInUtc.getTime()) / (1000 * 60 * 60)
  );

  if (workedHours < policy.absentUnderHours) return 'Absent';
  if (workedHours < policy.halfDayHours) return 'HalfDay';
  return currentStatus === 'Late' ? 'Late' : 'Present';
}