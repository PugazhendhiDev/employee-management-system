import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'HalfDay';

interface DisplayTzPrefs {
  mode: DisplayTzMode;
  manualTimeZone: string;
}

interface BranchOption {
  id: string;
  name: string;
  city?: string | null;
}

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  status?: 'Active' | 'Inactive';
  joiningDate?: string | null;
  createdAt?: string;
  timezone?: string;
  branchId?: string | null;
  branch?: {
    id: string;
    name: string;
    city?: string | null;
  } | null;
  shift?: {
    id: string;
    name: string;
    timeZone: string;
  } | null;
}

interface AttendanceRecord {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  isManualLock?: boolean;
  isAutoClosed?: boolean;
  remarks?: string | null;
  employee: EmployeeOption;
}

interface RosterRow {
  key: string;
  employee: EmployeeOption;
  date: string;
  record: AttendanceRecord | null;
  isUnrecorded: boolean;
}

interface CurrentUser {
  role?: string;
  organizationId?: string | null;
  branchId?: string | null;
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

function getEmployeeStartDateKey(emp: EmployeeOption, shiftZone: string): string | null {
  const raw = emp.joiningDate || emp.createdAt;
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  const zone = isValidTimeZone(shiftZone) ? shiftZone : 'Asia/Kolkata';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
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

const EMPTY_FORM = {
  status: 'Present' as AttendanceStatus,
  checkInLocal: '',
  checkOutLocal: '',
  lockStatus: false,
  remarks: '',
};

export default function AdminAttendancePage() {
  const today = getLocalTodayDate();
  const browserZone = getBrowserTimeZone();

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');

  const [profilePrefs, setProfilePrefs] = useState<DisplayTzPrefs>(() =>
    loadProfileDisplayTzPrefs()
  );
  const [viewerMode, setViewerMode] = useState<ViewerTzMode>('shift');
  const [manualViewerTz, setManualViewerTz] = useState<string>(
    () => loadProfileDisplayTzPrefs().manualTimeZone
  );

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>(today);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [editingRow, setEditingRow] = useState<RosterRow | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  const isOrgAdmin = currentUser?.role === 'OrgAdmin';
  const isBranchAdmin = currentUser?.role === 'BranchAdmin';

  const effectiveBranchId = useMemo(() => {
    if (isBranchAdmin) return currentUser?.branchId ?? undefined;
    return selectedBranchId || undefined;
  }, [isBranchAdmin, currentUser?.branchId, selectedBranchId]);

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

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/verify');
      setCurrentUser(res.data?.user ?? null);
    } catch {
      setCurrentUser(null);
    }
  }, []);

  const fetchBranches = useCallback(async () => {
    try {
      const res = await api.get('/branches');
      setBranches(res.data?.branches ?? []);
    } catch {
      setBranches([]);
    }
  }, []);

  const fetchEmployees = useCallback(async (branchId?: string) => {
    try {
      const res = await api.get('/employees', {
        params: {
          includeInactive: true,
          ...(branchId ? { branchId } : {}),
        },
      });
      const list: EmployeeOption[] = Array.isArray(res.data)
        ? res.data
        : res.data.employees ?? res.data.data ?? [];
      setEmployees(list);
    } catch {
      toast.error('Failed to load employees.');
    }
  }, []);

  const fetchAttendance = useCallback(async (selectedDate: string, branchId?: string) => {
    try {
      setLoading(true);
      const clampedDate = clampToTodayDate(selectedDate);
      const res = await api.get('/attendance', {
        params: {
          date: clampedDate,
          ...(branchId ? { branchId } : {}),
        },
      });
      const data = res.data;
      const list: AttendanceRecord[] = Array.isArray(data)
        ? data
        : data.records ?? data.attendances ?? data.attendance ?? data.data ?? [];
      setRecords(list);
    } catch {
      toast.error('Failed to load attendance logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCurrentUser();
  }, [fetchCurrentUser]);

  useEffect(() => {
    if (isOrgAdmin) {
      void fetchBranches();
    }
  }, [isOrgAdmin, fetchBranches]);

  useEffect(() => {
    void fetchEmployees(effectiveBranchId);
  }, [fetchEmployees, effectiveBranchId]);

  useEffect(() => {
    void fetchAttendance(dateFilter, effectiveBranchId);
  }, [fetchAttendance, dateFilter, effectiveBranchId]);

  const rosterRows = useMemo<RosterRow[]>(() => {
    const recordByEmpId = new Map<string, AttendanceRecord>();
    for (const rec of records) {
      recordByEmpId.set(rec.employee.id, rec);
    }

    const merged: RosterRow[] = [];
    const seenEmpIds = new Set<string>();

    for (const emp of employees) {
      const rec = recordByEmpId.get(emp.id) ?? null;
      if (emp.status === 'Inactive' && !rec) continue;

      const shiftZone = emp.shift?.timeZone || emp.timezone || 'Asia/Kolkata';
      const startDateKey = getEmployeeStartDateKey(emp, shiftZone);
      if (!rec && startDateKey && dateFilter < startDateKey) continue;

      seenEmpIds.add(emp.id);
      merged.push({
        key: rec?.id ?? `unrecorded:${emp.id}:${dateFilter}`,
        employee: {
          ...emp,
          email: emp.email ?? rec?.employee.email,
          branch: emp.branch ?? rec?.employee.branch,
          shift: emp.shift ?? rec?.employee.shift,
          timezone: emp.timezone ?? rec?.employee.timezone,
        },
        date: rec?.date ?? dateFilter,
        record: rec,
        isUnrecorded: !rec,
      });
    }

    for (const rec of records) {
      if (seenEmpIds.has(rec.employee.id)) continue;
      merged.push({
        key: rec.id,
        employee: rec.employee,
        date: rec.date,
        record: rec,
        isUnrecorded: false,
      });
    }

    return merged;
  }, [employees, records, dateFilter]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rosterRows;
    return rosterRows.filter((row) => {
      const fullName = `${row.employee.firstName} ${row.employee.lastName}`.toLowerCase();
      const email = (row.employee.email ?? '').toLowerCase();
      const branchName = (row.employee.branch?.name ?? '').toLowerCase();
      const shiftName = (row.employee.shift?.name ?? '').toLowerCase();
      const shiftZone = (row.employee.shift?.timeZone || row.employee.timezone || '').toLowerCase();
      const statusLabel = (row.record?.status ?? 'Not Checked In').toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
        branchName.includes(q) ||
        shiftName.includes(q) ||
        shiftZone.includes(q) ||
        statusLabel.includes(q)
      );
    });
  }, [rosterRows, searchQuery]);

  const openEditModal = (row: RosterRow) => {
    setEditingRow(row);
    const rec = row.record;
    setEditForm({
      status: rec?.status ?? 'Present',
      checkInLocal: isoToLocalDateTimeInput(rec?.checkIn ?? null),
      checkOutLocal: isoToLocalDateTimeInput(rec?.checkOut ?? null),
      lockStatus: Boolean(rec?.isManualLock),
      remarks: rec?.remarks ?? '',
    });
  };

  const closeModal = () => {
    if (saving) return;
    setEditingRow(null);
    setEditForm(EMPTY_FORM);
  };

  const handleRosterDateChange = (value: string) => {
    const clamped = clampToTodayDate(value);
    setDateFilter(clamped);
    setEditingRow(null);
  };

  const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingRow) return;

    const targetDate = clampToTodayDate(dateFilter);
    const clampedCheckIn = editForm.checkInLocal
      ? clampDateTimeToDate(editForm.checkInLocal, targetDate)
      : '';
    const clampedCheckOut = editForm.checkOutLocal
      ? clampDateTimeToDate(editForm.checkOutLocal, targetDate)
      : '';

    const checkInIso = toIsoOrUndefined(clampedCheckIn, targetDate);
    const checkOutIso = toIsoOrUndefined(clampedCheckOut, targetDate);

    const effectiveCheckInIso = checkInIso ?? editingRow.record?.checkIn ?? undefined;
    const effectiveCheckOutIso = checkOutIso ?? editingRow.record?.checkOut ?? undefined;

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

    const existingCheckInIso = editingRow.record?.checkIn
      ? new Date(editingRow.record.checkIn).toISOString()
      : undefined;
    const existingCheckOutIso = editingRow.record?.checkOut
      ? new Date(editingRow.record.checkOut).toISOString()
      : undefined;

    const checkInToSend =
      checkInIso && checkInIso !== existingCheckInIso ? checkInIso : undefined;
    const checkOutToSend =
      checkOutIso && checkOutIso !== existingCheckOutIso ? checkOutIso : undefined;

    try {
      setSaving(true);
      await api.post('/attendance/mark', {
        employeeId: editingRow.employee.id,
        date: targetDate,
        status: editForm.status,
        checkIn: checkInToSend,
        checkOut: checkOutToSend,
        lockStatus: editForm.lockStatus,
        isManualLock: editForm.lockStatus,
        remarks: editForm.remarks.trim() || null,
      });
      toast.success(
        editingRow.isUnrecorded ? 'Attendance record created.' : 'Attendance updated.'
      );
      await fetchAttendance(targetDate, effectiveBranchId);
      setEditingRow(null);
      setEditForm(EMPTY_FORM);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || 'Failed to save attendance.');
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
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold text-slate-900">Attendance Roster</h1>
            {isBranchAdmin && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-200 text-slate-700">
                Branch Scoped
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Policy cutoffs follow each employee's shift zone. Profile display TZ:{' '}
            <span className="font-medium text-slate-700">{activeProfileDisplayZone}</span> (
            {profilePrefs.mode}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, branch, TZ..."
            aria-label="Search employees"
            className="w-60 px-3.5 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
          />

          {isOrgAdmin && branches.length > 0 && (
            <select
              value={selectedBranchId}
              onChange={(e) => {
                setSelectedBranchId(e.target.value);
                setEditingRow(null);
              }}
              aria-label="Filter attendance by branch"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="">All Branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.city ? ` (${branch.city})` : ''}
                </option>
              ))}
            </select>
          )}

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

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading attendance roster...</p>
        ) : filteredRows.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {searchQuery.trim()
              ? 'No matching employees for this filter.'
              : 'No employees found for this date.'}
          </p>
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
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRows.map((row) => {
                  const rec = row.record;
                  const shiftZone =
                    row.employee.shift?.timeZone ||
                    row.employee.timezone ||
                    'Asia/Kolkata';
                  const displayZone = resolvedViewerZone ?? shiftZone;

                  return (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-slate-900">
                          {row.employee.firstName} {row.employee.lastName}
                        </div>
                        {row.employee.email && (
                          <div className="text-xs text-slate-600">{row.employee.email}</div>
                        )}
                        <div className="text-xs text-slate-400">
                          {row.employee.branch?.name ? `${row.employee.branch.name} · ` : ''}
                          {row.employee.shift?.name || 'Default'} · {shiftZone}
                        </div>
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {row.date.slice(0, 10)}
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {renderTimeCell(rec?.checkIn ?? null, shiftZone, displayZone)}
                      </td>
                      <td className="py-3.5 px-6 text-slate-700">
                        {renderTimeCell(rec?.checkOut ?? null, shiftZone, displayZone, {
                          isAutoClosed: rec?.isAutoClosed,
                          isCheckOut: true,
                        })}
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex flex-wrap items-center gap-2">
                          {rec ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                              {rec.status}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
                              Not Checked In
                            </span>
                          )}
                          {rec?.isManualLock && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              Locked
                            </span>
                          )}
                          {!rec?.isManualLock && rec?.isAutoClosed && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800">
                              Auto-Flagged
                            </span>
                          )}
                        </div>
                        {rec?.remarks && (
                          <div className="mt-1 text-xs text-slate-500">{rec.remarks}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="text-blue-600 hover:underline font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit attendance modal"
        >
          <form
            onSubmit={handleEditSubmit}
            className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingRow.employee.firstName} {editingRow.employee.lastName}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingRow.employee.email ? `${editingRow.employee.email} · ` : ''}
                  Shift Date: {dateFilter}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      status: e.target.value as AttendanceStatus,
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

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.lockStatus}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, lockStatus: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="font-medium">Lock against auto-jobs</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check In
                </label>
                <input
                  type="datetime-local"
                  min={dtMin}
                  max={dtMax}
                  value={editForm.checkInLocal}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      checkInLocal: e.target.value
                        ? clampDateTimeToDate(e.target.value, dateFilter)
                        : '',
                    }))
                  }
                  onBlur={(e) =>
                    setEditForm((prev) => ({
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check Out
                </label>
                <input
                  type="datetime-local"
                  min={dtMin}
                  max={dtMax}
                  value={editForm.checkOutLocal}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      checkOutLocal: e.target.value
                        ? clampDateTimeToDate(e.target.value, dateFilter)
                        : '',
                    }))
                  }
                  onBlur={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      checkOutLocal: e.target.value
                        ? clampDateTimeToDate(e.target.value, dateFilter)
                        : '',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Audit Remarks (optional)
                </label>
                <input
                  type="text"
                  value={editForm.remarks}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, remarks: e.target.value }))
                  }
                  placeholder="e.g., Verified incident override or approved travel adjustment"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : editingRow.isUnrecorded
                    ? 'Create & Save'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}