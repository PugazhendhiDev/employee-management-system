import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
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

interface UserDashboardData {
  employee: {
    firstName: string;
    lastName: string;
    designation: string;
    timezone?: string;
    branch?: {
      id: string;
      name: string;
      city?: string | null;
      timezone?: string;
    } | null;
    department: { name: string };
  };
  todayAttendance: {
    id: string;
    checkIn: string | null;
    checkOut: string | null;
    status: string;
  } | null;
  stats: {
    totalPresentDays: number;
    pendingLeaves: number;
    approvedLeaves: number;
  };
  recentLeaves: {
    id: string;
    type: string;
    startDate: string;
    endDate: string;
    status: "Pending" | "Approved" | "Rejected";
  }[];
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

export default function UserDashboard() {
  const deviceTz = getDeviceTimeZone();

  const [data, setData] = useState<UserDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [clocking, setClocking] = useState<boolean>(false);
  const [tzPrefs, setTzPrefs] = useState<DisplayTzPrefs>(() => loadDisplayTzPrefs());

  const activeDisplayTz =
    tzPrefs.mode === "auto" ? deviceTz : tzPrefs.manualTimeZone;

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await api.get("/dashboard");
      setData(res.data ?? null);
    } catch {
      toast.error("Failed to load your dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const syncPrefs = () => setTzPrefs(loadDisplayTzPrefs());
    window.addEventListener("ems-display-tz-updated", syncPrefs);
    window.addEventListener("storage", syncPrefs);
    return () => {
      window.removeEventListener("ems-display-tz-updated", syncPrefs);
      window.removeEventListener("storage", syncPrefs);
    };
  }, []);

  const handleClockIn = async () => {
    try {
      setClocking(true);
      await api.post("/attendance/check-in", {
        clientTimeZone: activeDisplayTz,
      });
      toast.success("Checked in successfully!");
      await fetchDashboard();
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
      toast.success("Checked out successfully!");
      await fetchDashboard();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || "Check-out failed.");
      }
    } finally {
      setClocking(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  if (!data) {
    return (
      <p className="text-sm text-red-600">
        Employee profile not found. Please contact your Admin.
      </p>
    );
  }

  const { employee, todayAttendance, stats, recentLeaves } = data;

  return (
    <div className="space-y-6">
      <ToastContainer />
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Welcome, {employee.firstName} {employee.lastName}
          </h2>
          <p className="text-sm text-slate-500">
            {employee.designation} • {employee.department.name}
            {employee.branch?.name ? ` • ${employee.branch.name}` : ""}
          </p>
          {todayAttendance?.checkIn && (
            <p className="mt-1 text-xs text-slate-500">
              Today&apos;s Check-In:{" "}
              <span className="font-medium text-slate-700">
                {formatUtcTime(todayAttendance.checkIn, activeDisplayTz)} ({activeDisplayTz})
              </span>
              {todayAttendance.checkOut && (
                <>
                  {" "}
                  • Check-Out:{" "}
                  <span className="font-medium text-slate-700">
                    {formatUtcTime(todayAttendance.checkOut, activeDisplayTz)}
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!todayAttendance ? (
            <button
              type="button"
              disabled={clocking}
              onClick={() => void handleClockIn()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg transition cursor-pointer"
            >
              {clocking ? "Processing..." : "Check In"}
            </button>
          ) : !todayAttendance.checkOut ? (
            <button
              type="button"
              disabled={clocking}
              onClick={() => void handleClockOut()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 rounded-lg transition cursor-pointer"
            >
              {clocking ? "Processing..." : "Check Out"}
            </button>
          ) : (
            <span className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700">
              Shift Completed Today
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Present Days
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalPresentDays}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Approved Leaves
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {stats.approvedLeaves}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Pending Leaves
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-600 tabular-nums">
            {stats.pendingLeaves}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Leave Requests
          </h2>
          <Link
            to="/leaves"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            Apply / View all
          </Link>
        </div>

        {recentLeaves.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            You haven&apos;t applied for any leaves yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {recentLeaves.map((leave) => (
              <div
                key={leave.id}
                className="px-6 py-3.5 flex items-center justify-between text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{leave.type}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatBusinessDate(leave.startDate)} –{" "}
                    {formatBusinessDate(leave.endDate)}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    leave.status === "Approved"
                      ? "bg-emerald-100 text-emerald-700"
                      : leave.status === "Rejected"
                      ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {leave.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}