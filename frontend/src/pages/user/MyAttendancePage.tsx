import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";
import { formatBusinessDate, formatUtcTime } from "../../utils/attendance-time";

const TZ_STORAGE_KEY = "ems_display_tz_prefs";

type DisplayTzMode = "auto" | "manual";

interface DisplayTzPrefs {
    mode: DisplayTzMode;
    manualTimeZone: string;
}

interface AttendanceRecord {
    id: string;
    date: string;
    checkIn: string | null;
    checkOut: string | null;
    status: "Present" | "Absent" | "Late" | "HalfDay";
    isManualLock?: boolean;
    isAutoClosed?: boolean;
    remarks?: string | null;
    shiftTimeZone?: string;
    branch?: {
        id: string;
        name: string;
        timezone?: string;
    } | null;
}

function getDeviceTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    } catch {
        return "Asia/Kolkata";
    }
}

function isValidTimeZone(tz: string): boolean {
    try {
        Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
    } catch {
        return false;
    }
}

function loadDisplayTzPrefs(): DisplayTzPrefs {
    const deviceTz = getDeviceTimeZone();
    try {
        const raw = localStorage.getItem(TZ_STORAGE_KEY);
        if (!raw) return { mode: "auto", manualTimeZone: deviceTz };
        const parsed = JSON.parse(raw) as Partial<DisplayTzPrefs>;
        const mode: DisplayTzMode = parsed.mode === "manual" ? "manual" : "auto";
        const manualTimeZone =
            parsed.manualTimeZone && isValidTimeZone(parsed.manualTimeZone)
                ? parsed.manualTimeZone
                : deviceTz;
        return { mode, manualTimeZone };
    } catch {
        return { mode: "auto", manualTimeZone: deviceTz };
    }
}

function formatDateInZone(isoOrDate: string, timeZone: string): string {
    const zone = isValidTimeZone(timeZone) ? timeZone : "Asia/Kolkata";
    const parsed = new Date(isoOrDate);
    if (Number.isNaN(parsed.getTime())) return isoOrDate.slice(0, 10);
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(parsed);
}

export default function MyAttendancePage() {
    const deviceTz = getDeviceTimeZone();

    const [records, setRecords] = useState<AttendanceRecord[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [clocking, setClocking] = useState<boolean>(false);
    const [tzPrefs, setTzPrefs] = useState<DisplayTzPrefs>(() => loadDisplayTzPrefs());

    const activeDisplayTz =
        tzPrefs.mode === "auto" ? deviceTz : tzPrefs.manualTimeZone;

    const fetchMyAttendance = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.get("/attendance/me");
            const data = res.data;
            const list: AttendanceRecord[] = Array.isArray(data)
                ? data
                : data.records ?? data.attendances ?? data.attendance ?? data.data ?? [];
            setRecords(list);
        } catch {
            toast.error("Failed to load your attendance.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchMyAttendance();
    }, [fetchMyAttendance]);

    useEffect(() => {
        const syncPrefs = () => setTzPrefs(loadDisplayTzPrefs());
        window.addEventListener("ems-display-tz-updated", syncPrefs);
        window.addEventListener("storage", syncPrefs);
        return () => {
            window.removeEventListener("ems-display-tz-updated", syncPrefs);
            window.removeEventListener("storage", syncPrefs);
        };
    }, []);

    const latestRecord = records[0];
    const todayInZone = formatDateInZone(new Date().toISOString(), activeDisplayTz);
    const todayRecord =
        records.find(
            (r) =>
                r.date.slice(0, 10) === todayInZone ||
                formatDateInZone(r.date, r.shiftTimeZone || activeDisplayTz) === todayInZone
        ) ?? latestRecord;
    const hasOpenShift = Boolean(
        (todayRecord?.checkIn && !todayRecord?.checkOut) ||
            (latestRecord?.checkIn && !latestRecord?.checkOut)
    );
    const canCheckIn = !hasOpenShift;
    const canCheckOut = hasOpenShift;

    const handleClockIn = async () => {
        try {
            setClocking(true);
            await api.post("/attendance/check-in", {
                clientTimeZone: activeDisplayTz,
            });
            toast.success("Checked in.");
            await fetchMyAttendance();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.message || "Check-in failed.");
            }
        } finally {
            setClocking(false);
        }
    };

    const handleClockOut = async () => {
        try {
            setClocking(true);
            await api.post("/attendance/check-out", {
                clientTimeZone: activeDisplayTz,
            });
            toast.success("Checked out.");
            await fetchMyAttendance();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.message || "Check-out failed.");
            }
        } finally {
            setClocking(false);
        }
    };

    return (
        <div className="space-y-6">
            <ToastContainer />
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-semibold text-slate-900">My Attendance</h1>
                    <p className="text-sm text-slate-500">
                        Viewing in{" "}
                        <span className="font-medium text-slate-700">{activeDisplayTz}</span> (
                        {tzPrefs.mode}). Punches are stored in UTC and evaluated against your shift
                        policy.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        disabled={clocking || !canCheckIn}
                        onClick={() => void handleClockIn()}
                        className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
                    >
                        {clocking ? "Saving..." : "Check In"}
                    </button>
                    <button
                        type="button"
                        disabled={clocking || !canCheckOut}
                        onClick={() => void handleClockOut()}
                        className="px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
                    >
                        {clocking ? "Saving..." : "Check Out"}
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                {loading ? (
                    <p className="p-6 text-sm text-slate-500">Loading attendance...</p>
                ) : records.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">No attendance records yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                                    <th className="py-3 px-6">Shift Date</th>
                                    <th className="py-3 px-6">Check In</th>
                                    <th className="py-3 px-6">Check Out</th>
                                    <th className="py-3 px-6">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-sm">
                                {records.map((rec) => {
                                    const shiftTz = rec.shiftTimeZone ?? rec.branch?.timezone;
                                    const showShiftHint =
                                        Boolean(shiftTz) && shiftTz !== activeDisplayTz;

                                    return (
                                        <tr key={rec.id} className="hover:bg-slate-50">
                                            <td className="py-3.5 px-6 font-medium text-slate-900">
                                                <div>{formatBusinessDate(rec.date)}</div>
                                                {rec.branch?.name && (
                                                    <div className="text-xs font-normal text-slate-500">
                                                        {rec.branch.name}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-6 text-slate-700">
                                                {rec.checkIn ? (
                                                    <>
                                                        <div>
                                                            {formatUtcTime(rec.checkIn, activeDisplayTz)}{" "}
                                                            <span className="text-xs text-slate-500">
                                                                ({activeDisplayTz})
                                                            </span>
                                                        </div>
                                                        {showShiftHint && shiftTz && (
                                                            <div className="text-xs text-slate-400">
                                                                Shift: {formatUtcTime(rec.checkIn, shiftTz)} ({shiftTz})
                                                            </div>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-6 text-slate-700">
                                                {rec.checkOut ? (
                                                    <>
                                                        <div>
                                                            {formatUtcTime(rec.checkOut, activeDisplayTz)}{" "}
                                                            <span className="text-xs text-slate-500">
                                                                ({activeDisplayTz})
                                                            </span>
                                                        </div>
                                                        {showShiftHint && shiftTz && (
                                                            <div className="text-xs text-slate-400">
                                                                Shift: {formatUtcTime(rec.checkOut, shiftTz)} ({shiftTz})
                                                            </div>
                                                        )}
                                                    </>
                                                ) : rec.isAutoClosed ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                                                        Missed Out-Punch
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-6">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                                                        {rec.status}
                                                    </span>
                                                    {rec.isManualLock && (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                            Locked
                                                        </span>
                                                    )}
                                                </div>
                                                {rec.remarks && (
                                                    <div className="mt-1 text-xs text-slate-500">
                                                        {rec.remarks}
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