import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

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
    department: { name: string };
  };
}

export default function AdminLeavesPage() {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const url = statusFilter ? `/leaves?status=${statusFilter}` : "/leaves";
      const res = await api.get(url);
      setLeaves(res.data.leaves ?? []);
    } catch {
      toast.error("Failed to load leave requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLeaves();
  }, [statusFilter]);

  const filteredLeaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leaves;
    return leaves.filter((leave) => {
      const fullName =
        `${leave.employee.firstName} ${leave.employee.lastName}`.toLowerCase();
      const email = leave.employee.email.toLowerCase();
      const department = (leave.employee.department?.name ?? "").toLowerCase();
      const type = leave.type.toLowerCase();
      const reason = leave.reason.toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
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
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search employee, email, dept, reason..."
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