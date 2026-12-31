import { Link } from 'react-router-dom';
import AdminDashboard from '../admin/AdminDashboard';

export default function OrgAdminDashboard() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Organization Admin</h1>
          <p className="text-sm text-slate-500">
            Organization-wide branches, departments, employees, and attendance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/org/branches"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            Branches
          </Link>
          <Link
            to="/departments"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            Departments
          </Link>
          <Link
            to="/employees"
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition"
          >
            Employees
          </Link>
        </div>
      </div>

      <AdminDashboard />
    </div>
  );
}