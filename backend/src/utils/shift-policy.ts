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
  minAnomalyMinutes: number;
}

export const DEFAULT_SHIFT_POLICY: ShiftPolicy = {
  timeZone: 'Asia/Kolkata',
  startMinutes: 9 * 60,
  graceMinutes: 15,
  endMinutes: 17 * 60,
  earlyCheckInMinutes: 120,
  absentUnderHours: 1,
  halfDayHours: 4,
  minAnomalyMinutes: 5,
};

const MINUTES_PER_DAY = 24 * 60;

const PROTECTED_STATUSES = new Set<string>(['Leave', 'Holiday', 'OnDuty', 'WFH']);

function normalizeMinutes(minutes: number): number {
  return ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function assertValidTimeZone(tz: string): string {
  const trimmed = typeof tz === 'string' ? tz.trim() : '';
  if (!trimmed) {
    throw new AppError('Invalid IANA timezone: empty value', 400);
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return trimmed;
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
    employee.shift?.timeZone?.trim() ||
    employee.timezone?.trim() ||
    DEFAULT_SHIFT_POLICY.timeZone;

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
    halfDayHours:
      Number.isFinite(parsedHalfDay) && parsedHalfDay > 0
        ? parsedHalfDay
        : DEFAULT_SHIFT_POLICY.halfDayHours,
    minAnomalyMinutes: DEFAULT_SHIFT_POLICY.minAnomalyMinutes,
  };
}

export function getDateKeyInZone(date: Date, timeZone: string): string {
  const validZone = assertValidTimeZone(timeZone);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: validZone,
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
  const validZone = assertValidTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: validZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  return normalizeMinutes(hour * 60 + minute);
}

export function assertCheckInAllowed(checkInUtc: Date, policy: ShiftPolicy): void {
  const localMinutes = getMinutesOfDayInZone(checkInUtc, policy.timeZone);
  const start = normalizeMinutes(policy.startMinutes);
  const earlyWindow = Math.max(0, policy.earlyCheckInMinutes);

  const minutesBeforeStart = normalizeMinutes(start - localMinutes);
  const isTooEarly =
    minutesBeforeStart > earlyWindow && minutesBeforeStart < MINUTES_PER_DAY / 2;

  if (isTooEarly) {
    throw new AppError(
      `Check-in opens ${earlyWindow / 60}h before shift start (${policy.timeZone}).`,
      400
    );
  }
}

export function evaluateCheckInStatus(
  checkInUtc: Date,
  policy: ShiftPolicy
): AttendanceStatus {
  const localMinutes = getMinutesOfDayInZone(checkInUtc, policy.timeZone);
  const start = normalizeMinutes(policy.startMinutes);
  const grace = Math.max(0, policy.graceMinutes);

  const elapsedSinceStart = normalizeMinutes(localMinutes - start);
  return elapsedSinceStart > grace ? 'Late' : 'Present';
}

export function evaluateCheckOutStatus(
  checkInUtc: Date,
  checkOutUtc: Date,
  currentStatus: AttendanceStatus,
  policy: ShiftPolicy
): AttendanceStatus {
  if (PROTECTED_STATUSES.has(currentStatus)) {
    return currentStatus;
  }

  const workedMs = Math.max(0, checkOutUtc.getTime() - checkInUtc.getTime());
  const workedMinutes = workedMs / (1000 * 60);
  const workedHours = workedMs / (1000 * 60 * 60);

  if (workedMinutes < policy.minAnomalyMinutes) {
    return 'HalfDay';
  }

  if (workedHours < policy.absentUnderHours) {
    return 'Absent';
  }

  if (workedHours < policy.halfDayHours) {
    return 'HalfDay';
  }

  return currentStatus === 'Late' ? 'Late' : 'Present';
}