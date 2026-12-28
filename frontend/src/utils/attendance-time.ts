export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'India — IST (Asia/Kolkata)' },
  { value: 'America/New_York', label: 'US East — EST/EDT (America/New_York)' },
  { value: 'America/Chicago', label: 'US Central — CST/CDT (America/Chicago)' },
  { value: 'America/Los_Angeles', label: 'US West — PST/PDT (America/Los_Angeles)' },
  { value: 'Europe/London', label: 'UK — GMT/BST (Europe/London)' },
  { value: 'Asia/Singapore', label: 'Singapore — SGT (Asia/Singapore)' },
  { value: 'UTC', label: 'UTC' },
] as const;

export function formatUtcTime(value: string | null | undefined, timeZone?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

export function formatBusinessDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}