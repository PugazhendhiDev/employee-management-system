import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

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

interface LeaveRequest {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  employee: {
    firstName: string;
    lastName: string;
    email: string;
    designation: string;
    branch?: { id: string; name: string } | null;
    department: { name: string };
  };
}

export default function AdminLeavesPage() {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  const isOrgAdmin = currentUser?.role === "OrgAdmin";
  const isBranchAdmin = currentUser?.role === "BranchAdmin";

  const effectiveBranchId = useMemo(() => {
    if (isBranchAdmin) return currentUser?.branchId ?? undefined;
    return selectedBranchId || undefined;
  }, [isBranchAdmin, currentUser?.branchId, selectedBranchId]);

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

  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/leaves", {
        params: {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
        },
      });
      setLeaves(res.data.leaves ?? []);
    } catch {
      toast.error("Failed to load leave requests.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, effectiveBranchId]);

  useEffect(() => {
    void fetchCurrentUser();
  }, [fetchCurrentUser]);

  useEffect(() => {
    if (isOrgAdmin) {
      void fetchBranches();
    }
  }, [isOrgAdmin, fetchBranches]);

  useEffect(() => {
    void fetchLeaves();
  }, [fetchLeaves]);

  const filteredLeaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leaves;
    return leaves.filter((leave) => {
      const fullName =
        `${leave.employee.firstName} ${leave.employee.lastName}`.toLowerCase();
      const email = leave.employee.email.toLowerCase();
      const branch = (leave.employee.branch?.name ?? "").toLowerCase();
      const department = (leave.employee.department?.name ?? "").toLowerCase();
      const type = leave.type.toLowerCase();
      const reason = leave.reason.toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
        branch.includes(q) ||
        department.includes(q) ||
        type.includes(q) ||
        reason.includes(q)
      );
    });
  }, [leaves, searchQuery]);

  const handleStatusUpdate = async (
    id: string,
    status: "Approved" | "Rejected"
  ) => {
    try {
      await api.patch(`/leaves/${id}/status`, { status });
      toast.success(`Leave ${status.toLowerCase()} successfully.`);
      void fetchLeaves();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || "Failed to update leave.");
      }
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {["", "Pending", "Approved", "Rejected"].map((status) => (
            <button
              key={status || "ALL"}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                statusFilter === status
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {status || "All"}
            </button>
          ))}

          {isOrgAdmin && branches.length > 0 && (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              aria-label="Filter leave requests by branch"
              className="ml-2 px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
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

          {isBranchAdmin && (
            <span className="ml-2 inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-200 text-slate-700">
              Branch Scoped
            </span>
          )}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search employee, email, branch, dept..."
          aria-label="Search leave requests"
          className="w-72 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading leaves...</p>
        ) : filteredLeaves.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {searchQuery.trim()
              ? "No matching leave requests found."
              : "No leave requests found."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-6">Leave Type</th>
                  <th className="py-3 px-6">Dates</th>
                  <th className="py-3 px-6">Reason</th>
                  <th className="py-3 px-6">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredLeaves.map((leave) => (
                  <tr key={leave.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900">
                        {leave.employee.firstName} {leave.employee.lastName}
                      </p>
                      <p className="text-xs text-slate-600">
                        {leave.employee.email}
                      </p>
                      <p className="text-xs text-slate-500">
                        {leave.employee.branch?.name
                          ? `${leave.employee.branch.name} · `
                          : ""}
                        {leave.employee.department?.name}
                      </p>
                    </td>
                    <td className="py-3.5 px-6 text-slate-700">{leave.type}</td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {new Date(leave.startDate).toLocaleDateString()} –{" "}
                      {new Date(leave.endDate).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600 max-w-xs truncate">
                      {leave.reason}
                    </td>
                    <td className="py-3.5 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          leave.status === "Approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : leave.status === "Rejected"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {leave.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right space-x-3">
                      {leave.status === "Pending" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusUpdate(leave.id, "Approved")
                            }
                            className="text-emerald-600 hover:underline font-medium cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusUpdate(leave.id, "Rejected")
                            }
                            className="text-red-600 hover:underline font-medium cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}