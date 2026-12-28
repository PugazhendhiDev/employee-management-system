import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import api from '../../api/axios';
import { formatUtcTime } from '../../utils/attendance-time';

const TZ_STORAGE_KEY = 'ems_display_tz_prefs';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
  'UTC',
] as const;

type DisplayTzMode = 'auto' | 'manual';
type ViewerTzMode = 'shift' | DisplayTzMode;

interface DisplayTzPrefs {
  mode: DisplayTzMode;
  manualTimeZone: string;
}

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  timezone?: string;
  shift?: {
    id: string;
    name: string;
    timeZone: string;
  } | null;
}

interface AttendanceRow {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: 'Present' | 'Absent' | 'Late' | 'HalfDay';
  isManualLock?: boolean;
  isAutoClosed?: boolean;
  remarks?: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    timezone?: string;
    shift?: {
      id: string;
      name: string;
      timeZone: string;
    } | null;
  };
}

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function loadProfileDisplayTzPrefs(): DisplayTzPrefs {
  const deviceTz = getBrowserTimeZone();
  try {
    const raw = localStorage.getItem(TZ_STORAGE_KEY);
    if (!raw) return { mode: 'auto', manualTimeZone: deviceTz };
    const parsed = JSON.parse(raw) as Partial<DisplayTzPrefs>;
    const mode: DisplayTzMode = parsed.mode === 'manual' ? 'manual' : 'auto';
    const manualTimeZone =
      parsed.manualTimeZone && isValidTimeZone(parsed.manualTimeZone)
        ? parsed.manualTimeZone
        : deviceTz;
    return { mode, manualTimeZone };
  } catch {
    return { mode: 'auto', manualTimeZone: deviceTz };
  }
}

function getLocalTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalNowDateTime(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function clampToTodayDate(value: string): string {
  const today = getLocalTodayDate();
  if (!value) return today;
  return value > today ? today : value;
}

function getLocalMinMaxDateTime(targetDate: string): { min: string; max: string } {
  const today = getLocalTodayDate();
  const safeDate = clampToTodayDate(targetDate);
  const nowLocal = getLocalNowDateTime();
  const dayStart = `${safeDate}T00:00`;
  const dayEnd =
    safeDate === today ? (nowLocal < dayStart ? dayStart : nowLocal) : `${safeDate}T23:59`;
  return { min: dayStart, max: dayEnd };
}

function clampDateTimeToDate(value: string, targetDate: string): string {
  if (!value) return '';
  const { min, max } = getLocalMinMaxDateTime(targetDate);
  const timePart = value.includes('T') ? value.slice(11, 16) : '00:00';
  const normalized = `${targetDate}T${timePart}`;
  if (normalized < min) return min;
  if (normalized > max) return max;
  return normalized;
}

function isoToLocalDateTimeInput(isoValue: string | null): string {
  if (!isoValue) return '';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function toIsoOrUndefined(localValue: string, targetDate: string): string | undefined {
  if (!localValue) return undefined;
  const clamped = clampDateTimeToDate(localValue, targetDate);
  const parsed = new Date(clamped);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function renderTimeCell(
  value: string | null,
  shiftZone: string,
  displayZone: string,
  options?: { isAutoClosed?: boolean; isCheckOut?: boolean }
) {
  if (!value) {
    if (options?.isCheckOut && options.isAutoClosed) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
          Missed Out-Punch
        </span>
      );
    }
    return <span className="text-slate-400">—</span>;
  }

  const primaryFormatted = formatUtcTime(value, displayZone);
  const shiftFormatted = formatUtcTime(value, shiftZone);
  const showShiftSecondary =
    displayZone !== shiftZone && primaryFormatted !== shiftFormatted;

  return (
    <>
      <div className="font-medium text-slate-800">
        {primaryFormatted}{' '}
        <span className="text-xs font-normal text-slate-500">({displayZone})</span>
      </div>
      {showShiftSecondary && (
        <div className="text-xs text-slate-400">
          Shift: {shiftFormatted} ({shiftZone})
        </div>
      )}
    </>
  );
}

export default function AdminAttendancePage() {
  const today = getLocalTodayDate();
  const browserZone = getBrowserTimeZone();

  const [profilePrefs, setProfilePrefs] = useState<DisplayTzPrefs>(() =>
    loadProfileDisplayTzPrefs()
  );
  const [viewerMode, setViewerMode] = useState<ViewerTzMode>('shift');
  const [manualViewerTz, setManualViewerTz] = useState<string>(
    () => loadProfileDisplayTzPrefs().manualTimeZone
  );

  const [dateFilter, setDateFilter] = useState<string>(today);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const hydratedKeyRef = useRef<string>('');

  const [manualForm, setManualForm] = useState({
    employeeId: '',
    status: 'Present' as 'Present' | 'Absent' | 'Late' | 'HalfDay',
    checkInLocal: '',
    checkOutLocal: '',
    lockStatus: false,
    remarks: '',
  });

  useEffect(() => {
    const syncPrefs = () => {
      const next = loadProfileDisplayTzPrefs();
      setProfilePrefs(next);
      setManualViewerTz(next.manualTimeZone);
    };
    window.addEventListener('ems-display-tz-updated', syncPrefs);
    window.addEventListener('storage', syncPrefs);
    return () => {
      window.removeEventListener('ems-display-tz-updated', syncPrefs);
      window.removeEventListener('storage', syncPrefs);
    };
  }, []);

  const resolvedViewerZone = useMemo<string | null>(() => {
    if (viewerMode === 'shift') return null;
    if (viewerMode === 'auto') return browserZone;
    return isValidTimeZone(manualViewerTz) ? manualViewerTz : browserZone;
  }, [viewerMode, browserZone, manualViewerTz]);

  const activeProfileDisplayZone =
    profilePrefs.mode === 'auto' ? browserZone : profilePrefs.manualTimeZone;

  const { min: dtMin, max: dtMax } = getLocalMinMaxDateTime(dateFilter);

  const selectedRow = useMemo(
    () => rows.find((row) => row.employee.id === manualForm.employeeId) ?? null,
    [rows, manualForm.employeeId]
  );

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/employees');
      const list: EmployeeOption[] = Array.isArray(res.data)
        ? res.data
        : res.data.employees ?? res.data.data ?? [];
      setEmployees(list);
    } catch {
      toast.error('Failed to load employees.');
    }
  };

  const fetchAttendance = async (selectedDate: string) => {
    try {
      setLoading(true);
      const clampedDate = clampToTodayDate(selectedDate);
      const res = await api.get(`/attendance?date=${encodeURIComponent(clampedDate)}`);
      const data = res.data;
      const list: AttendanceRow[] = Array.isArray(data)
        ? data
        : data.records ?? data.attendances ?? data.attendance ?? data.data ?? [];
      setRows(list);
    } catch {
      toast.error('Failed to load attendance logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchAttendance(dateFilter);
  }, [dateFilter]);

  useEffect(() => {
    if (!manualForm.employeeId) {
      hydratedKeyRef.current = '';
      return;
    }

    const key = `${manualForm.employeeId}:${dateFilter}`;
    if (hydratedKeyRef.current === key) return;

    const existing = rows.find((row) => row.employee.id === manualForm.employeeId);
    hydratedKeyRef.current = key;

    if (!existing) {
      setManualForm((prev) => ({
        ...prev,
        status: 'Present',
        checkInLocal: '',
        checkOutLocal: '',
        lockStatus: false,
        remarks: '',
      }));
      return;
    }

    setManualForm((prev) => ({
      ...prev,
      status: existing.status,
      checkInLocal: isoToLocalDateTimeInput(existing.checkIn),
      checkOutLocal: isoToLocalDateTimeInput(existing.checkOut),
      lockStatus: Boolean(existing.isManualLock),
      remarks: existing.remarks ?? '',
    }));
  }, [manualForm.employeeId, dateFilter, rows]);

  const handleRosterDateChange = (value: string) => {
    const clamped = clampToTodayDate(value);
    hydratedKeyRef.current = '';
    setDateFilter(clamped);
    setManualForm((prev) => ({
      ...prev,
      checkInLocal: prev.checkInLocal ? clampDateTimeToDate(prev.checkInLocal, clamped) : '',
      checkOutLocal: prev.checkOutLocal
        ? clampDateTimeToDate(prev.checkOutLocal, clamped)
        : '',
    }));
  };

  const handleManualSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!manualForm.employeeId) {
      toast.error('Please select an employee.');
      return;
    }

    const targetDate = clampToTodayDate(dateFilter);
    const clampedCheckIn = manualForm.checkInLocal
      ? clampDateTimeToDate(manualForm.checkInLocal, targetDate)
      : '';
    const clampedCheckOut = manualForm.checkOutLocal
      ? clampDateTimeToDate(manualForm.checkOutLocal, targetDate)
      : '';

    const checkInIso = toIsoOrUndefined(clampedCheckIn, targetDate);
    const checkOutIso = toIsoOrUndefined(clampedCheckOut, targetDate);

    const effectiveCheckInIso = checkInIso ?? selectedRow?.checkIn ?? undefined;
    const effectiveCheckOutIso = checkOutIso ?? selectedRow?.checkOut ?? undefined;

    if (effectiveCheckOutIso && !effectiveCheckInIso) {
      toast.error('Set Check In before setting Check Out.');
      return;
    }
    if (
      effectiveCheckInIso &&
      effectiveCheckOutIso &&
      new Date(effectiveCheckOutIso) < new Date(effectiveCheckInIso)
    ) {
      toast.error('Check Out cannot be earlier than Check In.');
      return;
    }

    const existingCheckInIso = selectedRow?.checkIn
      ? new Date(selectedRow.checkIn).toISOString()
      : undefined;
    const existingCheckOutIso = selectedRow?.checkOut
      ? new Date(selectedRow.checkOut).toISOString()
      : undefined;

    const checkInToSend =
      checkInIso && checkInIso !== existingCheckInIso ? checkInIso : undefined;
    const checkOutToSend =
      checkOutIso && checkOutIso !== existingCheckOutIso ? checkOutIso : undefined;

    setManualForm((prev) => ({
      ...prev,
      checkInLocal: clampedCheckIn,
      checkOutLocal: clampedCheckOut,
    }));

    try {
      setSaving(true);
      await api.post('/attendance/mark', {
        employeeId: manualForm.employeeId,
        date: targetDate,
        status: manualForm.status,
        checkIn: checkInToSend,
        checkOut: checkOutToSend,
        lockStatus: manualForm.lockStatus,
        isManualLock: manualForm.lockStatus,
        remarks: manualForm.remarks.trim() || null,
      });
      toast.success('Attendance updated.');
      await fetchAttendance(targetDate);
      hydratedKeyRef.current = '';
      setManualForm({
        employeeId: '',
        status: 'Present',
        checkInLocal: '',
        checkOutLocal: '',
        lockStatus: false,
        remarks: '',
      });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || 'Failed to save override.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer />

      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Attendance Roster</h1>
          <p className="text-sm text-slate-500">
            Policy cutoffs follow each employee's shift zone. Profile display TZ:{' '}
            <span className="font-medium text-slate-700">{activeProfileDisplayZone}</span> (
            {profilePrefs.mode}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={viewerMode}
            onChange={(e) => setViewerMode(e.target.value as ViewerTzMode)}
            aria-label="View timezone mode"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            <option value="shift">Shift Zone (per row)</option>
            <option value="auto">Auto (Device · {browserZone})</option>
            <option value="manual">Manual TZ</option>
          </select>

          {viewerMode === 'manual' && (
            <select
              value={manualViewerTz}
              onChange={(e) => setManualViewerTz(e.target.value)}
              aria-label="Manual view timezone"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            value={dateFilter}
            max={today}
            onChange={(e) => handleRosterDateChange(e.target.value)}
            onBlur={(e) => handleRosterDateChange(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>
      </div>

      <form
        onSubmit={handleManualSubmit}
        className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-6 gap-4 items-end"
      >
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Employee</label>
          <select
            required
            value={manualForm.employeeId}
            onChange={(e) => {
              hydratedKeyRef.current = '';
              setManualForm((prev) => ({ ...prev, employeeId: e.target.value }));
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            <option value="" disabled hidden>
              Select employee
            </option>
            {employees.map((emp) => {
              const tz = emp.shift?.timeZone || emp.timezone || 'Asia/Kolkata';
              return (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName} ({tz})
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
          <select
            value={manualForm.status}
            onChange={(e) =>
              setManualForm((prev) => ({
                ...prev,
                status: e.target.value as 'Present' | 'Absent' | 'Late' | 'HalfDay',
              }))
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            <option value="Present">Present</option>
            <option value="Late">Late</option>
            <option value="HalfDay">HalfDay</option>
            <option value="Absent">Absent</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Check In</label>
          <input
            type="datetime-local"
            min={dtMin}
            max={dtMax}
            value={manualForm.checkInLocal}
            onChange={(e) =>
              setManualForm((prev) => ({
                ...prev,
                checkInLocal: e.target.value
                  ? clampDateTimeToDate(e.target.value, dateFilter)
                  : '',
              }))
            }
            onBlur={(e) =>
              setManualForm((prev) => ({
                ...prev,
                checkInLocal: e.target.value
                  ? clampDateTimeToDate(e.target.value, dateFilter)
                  : '',
              }))
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Check Out</label>
          <input
            type="datetime-local"
            min={dtMin}
            max={dtMax}
            value={manualForm.checkOutLocal}
            onChange={(e) =>
              setManualForm((prev) => ({
                ...prev,
                checkOutLocal: e.target.value
                  ? clampDateTimeToDate(e.target.value, dateFilter)
                  : '',
              }))
            }
            onBlur={(e) =>
              setManualForm((prev) => ({
                ...prev,
                checkOutLocal: e.target.value
                  ? clampDateTimeToDate(e.target.value, dateFilter)
                  : '',
              }))
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={manualForm.lockStatus}
              onChange={(e) =>
                setManualForm((prev) => ({ ...prev, lockStatus: e.target.checked }))
              }
              className="rounded border-slate-300"
            />
            <span className="font-medium">Lock against auto-jobs</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition cursor-pointer"
          >
            {saving ? 'Applying...' : 'Apply Override'}
          </button>
        </div>

        <div className="md:col-span-6">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Audit Remarks (optional)
          </label>
          <input
            type="text"
            value={manualForm.remarks}
            onChange={(e) =>
              setManualForm((prev) => ({ ...prev, remarks: e.target.value }))
            }
            placeholder="e.g., Verified incident override or approved travel adjustment"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading attendance...</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No attendance records for this date.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-6">Shift Date</th>
                  <th className="py-3 px-6">Check In</th>
                  <th className="py-3 px-6">Check Out</th>
                  <th className="py-3 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {rows.map((row) => {
                  const shiftZone =
                    row.employee.shift?.timeZone ||
                    row.employee.timezone ||
                    'Asia/Kolkata';
                  const displayZone = resolvedViewerZone ?? shiftZone;

                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-slate-900">
                          {row.employee.firstName} {row.employee.lastName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.employee.shift?.name || 'Default'} · {shiftZone}
                        </div>
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {row.date.slice(0, 10)}
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {renderTimeCell(row.checkIn, shiftZone, displayZone)}
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {renderTimeCell(row.checkOut, shiftZone, displayZone, {
                          isAutoClosed: row.isAutoClosed,
                          isCheckOut: true,
                        })}
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                            {row.status}
                          </span>
                          {row.isManualLock && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              Locked
                            </span>
                          )}
                          {!row.isManualLock && row.isAutoClosed && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800">
                              Auto-Flagged
                            </span>
                          )}
                        </div>
                        {row.remarks && (
                          <div className="mt-1 text-xs text-slate-500">
                            {row.remarks}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}