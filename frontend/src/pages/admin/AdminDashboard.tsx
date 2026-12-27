import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

interface DashboardStats {
  totalEmployees: number;
  totalDepartments: number;
  presentToday: number;
  pendingLeaves: number;
}

interface RecentLeave {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  employee: {
    firstName: string;
    lastName: string;
    designation: string;
    department: { name: string };
  };
}

interface TodayAttendance {
  id: string;
  checkIn: string | null;
  status: string;
  employee: {
    firstName: string;
    lastName: string;
    designation: string;
    department: { name: string };
  };
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalEmployees: 0,
    totalDepartments: 0,
    presentToday: 0,
    pendingLeaves: 0,
  });
  const [recentLeaves, setRecentLeaves] = useState<RecentLeave[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<TodayAttendance[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await api.get("/dashboard");
        setStats(res.data.stats);
        setRecentLeaves(res.data.recentLeaves);
        setTodayAttendance(res.data.todayAttendance);
      } catch {
        toast.error("Failed to load dashboard summary.");
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, []);

  if (loading) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  return (
    <div className="space-y-6">
      <ToastContainer/>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Active Employees
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalEmployees}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Departments
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalDepartments}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Present Today
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {stats.presentToday}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Pending Leave Requests
            </h2>
            <Link
              to="/leaves"
              className="text-sm font-medium text-blue-600 hover:underline"
            >
              View all
            </Link>
          </div>

          {recentLeaves.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No pending leave requests.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentLeaves.map((leave) => (
                <div
                  key={leave.id}
                  className="px-6 py-3.5 flex items-center justify-between text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {leave.employee.firstName} {leave.employee.lastName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {leave.type} •{" "}
                      {new Date(leave.startDate).toLocaleDateString()} –{" "}
                      {new Date(leave.endDate).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                    {leave.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Today&apos;s Check-Ins
            </h2>
            <Link
              to="/attendance"
              className="text-sm font-medium text-blue-600 hover:underline"
            >
              View all
            </Link>
          </div>

          {todayAttendance.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No check-ins recorded today.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {todayAttendance.map((record) => (
                <div
                  key={record.id}
                  className="px-6 py-3.5 flex items-center justify-between text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {record.employee.firstName} {record.employee.lastName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {record.employee.department.name} •{" "}
                      {record.checkIn
                        ? new Date(record.checkIn).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Manual Entry"}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                    {record.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
