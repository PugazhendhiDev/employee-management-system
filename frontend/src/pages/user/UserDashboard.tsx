import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

interface UserDashboardData {
  employee: {
    firstName: string;
    lastName: string;
    designation: string;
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

export default function UserDashboard() {
  const [data, setData] = useState<UserDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [clocking, setClocking] = useState<boolean>(false);

  const fetchDashboard = async () => {
    try {
      const res = await api.get("/dashboard");
      setData(res.data);
    } catch {
      toast.error("Failed to load your dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleClockIn = async () => {
    try {
      setClocking(true);
      await api.post("/attendance/check-in");
      toast.success("Checked in successfully!");
      fetchDashboard();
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
      await api.post("/attendance/check-out");
      toast.success("Checked out successfully!");
      fetchDashboard();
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
      <ToastContainer/>
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Welcome, {employee.firstName} {employee.lastName}
          </h2>
          <p className="text-sm text-slate-500">
            {employee.designation} • {employee.department.name}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!todayAttendance ? (
            <button
              type="button"
              disabled={clocking}
              onClick={handleClockIn}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg transition cursor-pointer"
            >
              {clocking ? "Processing..." : "Check In"}
            </button>
          ) : !todayAttendance.checkOut ? (
            <button
              type="button"
              disabled={clocking}
              onClick={handleClockOut}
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
                    {new Date(leave.startDate).toLocaleDateString()} –{" "}
                    {new Date(leave.endDate).toLocaleDateString()}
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
