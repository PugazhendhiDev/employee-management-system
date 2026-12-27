import { useEffect, useState } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";;
import api from "../../api/axios";

interface AttendanceItem {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: "Present" | "Absent" | "Late" | "HalfDay";
}

export default function MyAttendancePage() {
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [clocking, setClocking] = useState<boolean>(false);

  const fetchAttendance = async () => {
    try {
      const res = await api.get("/attendance");
      setRecords(res.data.attendance);
    } catch {
      toast.error("Failed to load attendance history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, []);

  const handleClockIn = async () => {
    try {
      setClocking(true);
      await api.post("/attendance/check-in");
      toast.success("Checked in successfully!");
      fetchAttendance();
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
      fetchAttendance();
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
      <ToastContainer/>
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Daily Attendance
          </h2>
          <p className="text-xs text-slate-500">
            Mark your check-in and check-out times for today
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={clocking}
            onClick={handleClockIn}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg transition cursor-pointer"
          >
            Check In
          </button>
          <button
            type="button"
            disabled={clocking}
            onClick={handleClockOut}
            className="px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 rounded-lg transition cursor-pointer"
          >
            Check Out
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            My Attendance History
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading history...</p>
        ) : records.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No attendance records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-6">Check In</th>
                  <th className="py-3 px-6">Check Out</th>
                  <th className="py-3 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6 font-medium text-slate-900 tabular-nums">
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
