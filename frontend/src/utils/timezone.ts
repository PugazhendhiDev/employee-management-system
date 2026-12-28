export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
  'UTC',
] as const;

export type DisplayTzMode = 'auto' | 'manual';

export interface DisplayTzPrefs {
  mode: DisplayTzMode;
  manualTimeZone: string;
}

export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveDisplayTimeZone(
  prefs: DisplayTzPrefs,
  fallbackZone = 'Asia/Kolkata'
): string {
  if (prefs.mode === 'auto') {
    return getDeviceTimeZone();
  }
  return isValidTimeZone(prefs.manualTimeZone) ? prefs.manualTimeZone : fallbackZone;
}

export function formatInZone(
  value: string | Date | null | undefined,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }
): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const safeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  return new Intl.DateTimeFormat('en-US', {
    ...options,
    timeZone: safeZone,
  }).format(date);
}