import { useEffect, useState, type SubmitEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

interface AttendanceRecord {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: "Present" | "Absent" | "Late" | "HalfDay";
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    designation: string;
    department: { name: string };
  };
}

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
}

export default function AdminAttendancePage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [dateFilter, setDateFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [employeeId, setEmployeeId] = useState<string>("");
  const [markDate, setMarkDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [status, setStatus] = useState<string>("Present");

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const url = dateFilter ? `/attendance?date=${dateFilter}` : "/attendance";
      const res = await api.get(url);
      setRecords(res.data.attendance);
    } catch {
      toast.error("Failed to load attendance logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [dateFilter]);

  useEffect(() => {
    api
      .get("/employees")
      .then((res) => setEmployees(res.data.employees))
      .catch(() => {});
  }, []);

  const handleMarkSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!employeeId || !markDate || !status) {
      return toast.error("Please fill all fields.");
    }

    try {
      setSubmitting(true);
      await api.post("/attendance/mark", {
        employeeId,
        date: markDate,
        status,
      });
      toast.success("Attendance marked successfully.");
      fetchAttendance();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(
          error.response?.data?.message || "Failed to mark attendance."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer/>
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Mark / Update Employee Attendance
        </h2>
        <form
          onSubmit={handleMarkSubmit}
          className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Employee
            </label>
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="" disabled>
                Select employee
              </option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Date
            </label>
            <input
              type="date"
              required
              value={markDate}
              onChange={(e) => setMarkDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="HalfDay">HalfDay</option>
              <option value="Absent">Absent</option>
            </select>
          </div>

          <div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
            >
              {submitting ? "Saving..." : "Save Attendance"}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Attendance Logs
          </h2>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="text-sm text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading attendance...</p>
        ) : records.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No attendance records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-6">Check In</th>
                  <th className="py-3 px-6">Check Out</th>
                  <th className="py-3 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900">
                        {rec.employee.firstName} {rec.employee.lastName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rec.employee.department?.name}
                      </p>
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {new Date(rec.date).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {rec.checkIn
                        ? new Date(rec.checkIn).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {rec.checkOut
                        ? new Date(rec.checkOut).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="py-3.5 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          rec.status === "Present"
                            ? "bg-emerald-100 text-emerald-700"
                            : rec.status === "Absent"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {rec.status}
                      </span>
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
