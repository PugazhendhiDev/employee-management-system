import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

const MAX_DASHBOARD_ITEMS = 2;

interface BranchOption {
  id: string;
  name: string;
  city?: string | null;
}

interface CurrentUser {
  role?: string;
  organizationId?: string | null;
  branchId?: string | null;
}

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
    branch?: { name: string } | null;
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
    branch?: { name: string } | null;
    department: { name: string };
  };
}

export default function AdminDashboard() {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const [stats, setStats] = useState<DashboardStats>({
    totalEmployees: 0,
    totalDepartments: 0,
    presentToday: 0,
    pendingLeaves: 0,
  });
  const [recentLeaves, setRecentLeaves] = useState<RecentLeave[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<TodayAttendance[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const isOrgAdmin = currentUser?.role === "OrgAdmin";
  const isBranchAdmin = currentUser?.role === "BranchAdmin";

  const effectiveBranchId = useMemo(() => {
    if (isBranchAdmin) return currentUser?.branchId ?? undefined;
    return selectedBranchId || undefined;
  }, [isBranchAdmin, currentUser?.branchId, selectedBranchId]);

  const visibleLeaves = useMemo(
    () => recentLeaves.slice(0, MAX_DASHBOARD_ITEMS),
    [recentLeaves]
  );

  const visibleCheckIns = useMemo(
    () => todayAttendance.slice(0, MAX_DASHBOARD_ITEMS),
    [todayAttendance]
  );

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await api.get("/auth/verify");
      setCurrentUser(res.data?.user ?? null);
    } catch {
      setCurrentUser(null);
    }
  }, []);

  const fetchBranches = useCallback(async () => {
    try {
      const res = await api.get("/branches");
      setBranches(res.data?.branches ?? []);
    } catch {
      setBranches([]);
    }
  }, []);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/dashboard", {
        params: effectiveBranchId ? { branchId: effectiveBranchId } : undefined,
      });
      setStats(
        res.data?.stats ?? {
          totalEmployees: 0,
          totalDepartments: 0,
          presentToday: 0,
          pendingLeaves: 0,
        }
      );
      setRecentLeaves(res.data?.recentLeaves ?? []);
      setTodayAttendance(res.data?.todayAttendance ?? []);
    } catch {
      toast.error("Failed to load dashboard summary.");
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId]);

  useEffect(() => {
    void fetchCurrentUser();
  }, [fetchCurrentUser]);

  useEffect(() => {
    if (isOrgAdmin) {
      void fetchBranches();
    }
  }, [isOrgAdmin, fetchBranches]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return <p className="px-6 py-4 text-sm text-slate-500">Loading dashboard...</p>;
  }

  return (
    <div className="space-y-6 px-6 pb-6">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-semibold text-slate-900">
            Dashboard Overview
          </h1>
          {isBranchAdmin && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-200 text-slate-700">
              Branch Scoped
            </span>
          )}
        </div>

        {isOrgAdmin && branches.length > 0 && (
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            aria-label="Filter dashboard by branch"
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
                {branch.city ? ` (${branch.city})` : ""}
              </option>
            ))}
          </select>
        )}
      </div>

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

          {visibleLeaves.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No pending leave requests.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleLeaves.map((leave) => (
                <div
                  key={leave.id}
                  className="px-6 py-3.5 flex items-center justify-between text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {leave.employee.firstName} {leave.employee.lastName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {leave.employee.branch?.name
                        ? `${leave.employee.branch.name} • `
                        : ""}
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

          {visibleCheckIns.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No check-ins recorded today.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleCheckIns.map((record) => (
                <div
                  key={record.id}
                  className="px-6 py-3.5 flex items-center justify-between text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {record.employee.firstName} {record.employee.lastName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {record.employee.branch?.name
                        ? `${record.employee.branch.name} • `
                        : ""}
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