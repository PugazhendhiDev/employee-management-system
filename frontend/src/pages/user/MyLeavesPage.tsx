import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";
import { formatBusinessDate } from "../../utils/attendance-time";

interface LeaveItem {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  branch?: {
    id: string;
    name: string;
  } | null;
}

export default function MyLeavesPage() {
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [formData, setFormData] = useState({
    type: "Casual Leave",
    startDate: "",
    endDate: "",
    reason: "",
  });

  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/leaves");
      setLeaves(res.data?.leaves ?? []);
    } catch {
      toast.error("Failed to load leave requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLeaves();
  }, [fetchLeaves]);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedReason = formData.reason.trim();
    if (!formData.startDate || !formData.endDate || !trimmedReason) {
      toast.error("All fields are required.");
      return;
    }

    if (formData.endDate < formData.startDate) {
      toast.error("End date cannot be earlier than start date.");
      return;
    }

    try {
      setSubmitting(true);
      await api.post("/leaves", {
        ...formData,
        reason: trimmedReason,
      });
      toast.success("Leave request submitted!");
      setFormData({
        type: "Casual Leave",
        startDate: "",
        endDate: "",
        reason: "",
      });
      await fetchLeaves();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(
          error.response?.data?.message || "Failed to apply for leave."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm("Cancel this pending leave request?")) {
      return;
    }

    try {
      await api.delete(`/leaves/${id}`);
      toast.success("Leave request cancelled.");
      setLeaves((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || "Failed to cancel leave.");
      }
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer />
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Apply for Leave
        </h2>
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Leave Type
            </label>
            <select
              name="type"
              value={formData.type}
              onChange={handleChange}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Casual Leave">Casual Leave</option>
              <option value="Sick Leave">Sick Leave</option>
              <option value="Earned Leave">Earned Leave</option>
              <option value="Unpaid Leave">Unpaid Leave</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Start Date
            </label>
            <input
              name="startDate"
              type="date"
              required
              value={formData.startDate}
              onChange={handleChange}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              End Date
            </label>
            <input
              name="endDate"
              type="date"
              required
              min={formData.startDate || undefined}
              value={formData.endDate}
              onChange={handleChange}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Reason
            </label>
            <textarea
              name="reason"
              rows={2}
              required
              value={formData.reason}
              onChange={handleChange}
              placeholder="Briefly explain the reason for leave"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            My Leave History
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading leaves...</p>
        ) : leaves.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No leave requests found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Type</th>
                  <th className="py-3 px-6">Dates</th>
                  <th className="py-3 px-6">Reason</th>
                  <th className="py-3 px-6">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {leaves.map((leave) => (
                  <tr key={leave.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6 font-medium text-slate-900">
                      <div>{leave.type}</div>
                      {leave.branch?.name && (
                        <div className="text-xs font-normal text-slate-500">
                          {leave.branch.name}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {formatBusinessDate(leave.startDate)} –{" "}
                      {formatBusinessDate(leave.endDate)}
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
                    <td className="py-3.5 px-6 text-right">
                      {leave.status === "Pending" && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(leave.id)}
                          className="text-red-600 hover:underline font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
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