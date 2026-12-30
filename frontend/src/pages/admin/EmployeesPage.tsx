import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";
import { TIMEZONE_OPTIONS } from "../../utils/attendance-time";

interface Department {
    id: string;
    name: string;
}

interface Shift {
    id: string;
    name: string;
    timeZone: string;
}

interface Employee {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    designation: string;
    salary: string | null;
    joiningDate: string;
    status: "Active" | "Inactive";
    timezone: string;
    shiftId?: string | null;
    shift?: {
        id: string;
        name: string;
        timeZone: string;
    } | null;
    department: {
        id: string;
        name: string;
    };
}

const EMPTY_CREATE_FORM = {
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    adminPassword: "",
    phone: "",
    designation: "",
    salary: "",
    joiningDate: "",
    departmentId: "",
    timezone: "Asia/Kolkata",
    shiftId: "",
};

function getErrorMessage(error: unknown, fallback: string): string {
    if (axios.isAxiosError(error)) {
        return error.response?.data?.message || fallback;
    }
    return fallback;
}

function formatJoiningDate(dateStr: string): string {
    if (!dateStr) return "—";
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

function formatSalary(salary: string | null): string {
    if (salary === null || salary === "") return "—";
    const numeric = Number(salary);
    if (Number.isNaN(numeric)) return salary;
    return numeric.toLocaleString("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
}

export default function EmployeesPage() {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [onlyInactive, setOnlyInactive] = useState<boolean>(false);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [loading, setLoading] = useState<boolean>(true);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [showCreateModal, setShowCreateModal] = useState<boolean>(false);

    const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);
    const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
    const [savingEdit, setSavingEdit] = useState<boolean>(false);
    const [editForm, setEditForm] = useState({
        firstName: "",
        lastName: "",
        phone: "",
        designation: "",
        departmentId: "",
        timezone: "Asia/Kolkata",
        shiftId: "",
        status: "Active" as "Active" | "Inactive",
    });

    const [formData, setFormData] = useState(EMPTY_CREATE_FORM);

    const fetchEmployees = async (showInactive: boolean) => {
        try {
            setLoading(true);
            const empRes = await api.get("/employees", {
                params: { includeInactive: showInactive },
            });
            setEmployees(empRes.data.employees ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load employees."));
        } finally {
            setLoading(false);
        }
    };

    const fetchDepartments = async () => {
        try {
            const deptRes = await api.get("/departments");
            setDepartments(deptRes.data.departments ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load departments."));
        }
    };

    const fetchShifts = async () => {
        try {
            const shiftRes = await api.get("/shifts");
            setShifts(shiftRes.data.shifts ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load shifts."));
        }
    };

    useEffect(() => {
        void fetchEmployees(onlyInactive);
    }, [onlyInactive]);

    useEffect(() => {
        void fetchDepartments();
        void fetchShifts();
    }, []);

    const filteredEmployees = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return employees.filter((emp) => {
            if (onlyInactive && emp.status !== "Inactive") return false;
            if (!onlyInactive && emp.status === "Inactive") return false;

            if (!q) return true;
            const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
            const email = emp.email.toLowerCase();
            return fullName.includes(q) || email.includes(q);
        });
    }, [employees, onlyInactive, searchQuery]);

    const handleChange = (
        e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;

        if (name === "shiftId") {
            const selectedShift = shifts.find((s) => s.id === value);
            setFormData((prev) => ({
                ...prev,
                shiftId: value,
                timezone: selectedShift?.timeZone || prev.timezone,
            }));
            return;
        }

        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const closeCreateModal = () => {
        if (submitting) return;
        setShowCreateModal(false);
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setSubmitting(true);
            await api.post("/employees", {
                firstName: formData.firstName.trim(),
                lastName: formData.lastName.trim(),
                email: formData.email.trim(),
                password: formData.password,
                adminPassword: formData.adminPassword,
                phone: formData.phone.trim() || undefined,
                designation: formData.designation.trim(),
                salary: formData.salary ? Number(formData.salary) : undefined,
                joiningDate: formData.joiningDate || undefined,
                departmentId: formData.departmentId,
                timezone: formData.timezone.trim(),
                shiftId: formData.shiftId || undefined,
            });

            toast.success("Employee and user account created!");
            setFormData(EMPTY_CREATE_FORM);
            setShowCreateModal(false);
            void fetchEmployees(onlyInactive);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to create employee."));
        } finally {
            setSubmitting(false);
        }
    };

    const openEditModal = (emp: Employee) => {
        setShowCreateModal(false);
        setViewingEmployee(null);
        const resolvedShiftId = emp.shiftId ?? emp.shift?.id ?? "";
        setEditingEmployee(emp);
        setEditForm({
            firstName: emp.firstName,
            lastName: emp.lastName,
            phone: emp.phone ?? "",
            designation: emp.designation,
            departmentId: emp.department?.id ?? "",
            timezone: emp.shift?.timeZone ?? emp.timezone ?? "Asia/Kolkata",
            shiftId: resolvedShiftId,
            status: emp.status,
        });
    };

    const handleEditChange = (
        e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;

        if (name === "shiftId") {
            const selectedShift = shifts.find((s) => s.id === value);
            setEditForm((prev) => ({
                ...prev,
                shiftId: value,
                timezone:
                    selectedShift?.timeZone ||
                    editingEmployee?.timezone ||
                    prev.timezone,
            }));
            return;
        }

        setEditForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!editingEmployee) return;

        try {
            setSavingEdit(true);
            await api.patch(`/employees/${editingEmployee.id}`, {
                firstName: editForm.firstName.trim(),
                lastName: editForm.lastName.trim(),
                phone: editForm.phone.trim() || null,
                designation: editForm.designation.trim(),
                departmentId: editForm.departmentId,
                timezone: editForm.timezone.trim(),
                shiftId: editForm.shiftId || null,
                status: editForm.status,
            });

            toast.success("Employee shift & timezone updated.");
            setEditingEmployee(null);
            void fetchEmployees(onlyInactive);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to update employee."));
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDeactivate = async (id: string) => {
        if (
            !window.confirm(
                "Deactivate this employee? Their login access will be revoked, but past records will be retained."
            )
        ) {
            return;
        }

        try {
            await api.delete(`/employees/${id}`);
            toast.success("Employee deactivated.");
            if (viewingEmployee?.id === id) {
                setViewingEmployee(null);
            }
            void fetchEmployees(onlyInactive);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to deactivate."));
        }
    };

    const isCreateShiftLocked = Boolean(formData.shiftId);
    const isEditShiftLocked = Boolean(editForm.shiftId);

    return (
        <div className="space-y-6">
            <ToastContainer />
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                    <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name or email..."
                        aria-label="Search employees by name or email"
                        className="w-64 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                    />

                    <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={onlyInactive}
                            onChange={(e) => setOnlyInactive(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Show inactive (former) employees</span>
                    </label>
                </div>

                <button
                    type="button"
                    onClick={() => {
                        setViewingEmployee(null);
                        setEditingEmployee(null);
                        setShowCreateModal(true);
                    }}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition cursor-pointer"
                >
                    + Create Employee
                </button>
            </div>

            {showCreateModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Create employee modal"
                >
                    <form
                        onSubmit={handleSubmit}
                        className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-5 my-auto"
                    >
                        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    Create Employee & Login Account
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Confirm with your admin password to provision a new login account.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    First Name *
                                </label>
                                <input
                                    name="firstName"
                                    required
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Last Name *
                                </label>
                                <input
                                    name="lastName"
                                    required
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Email (Login ID) *
                                </label>
                                <input
                                    name="email"
                                    type="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Initial Password *
                                </label>
                                <input
                                    name="password"
                                    type="password"
                                    required
                                    minLength={6}
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Min 6 characters"
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Admin Password *
                                </label>
                                <input
                                    name="adminPassword"
                                    type="password"
                                    required
                                    autoComplete="current-password"
                                    value={formData.adminPassword}
                                    onChange={handleChange}
                                    placeholder="Confirm your admin password"
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Department *
                                </label>
                                <select
                                    name="departmentId"
                                    required
                                    value={formData.departmentId}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                    <option value="" disabled>
                                        Select department
                                    </option>
                                    {departments.map((dept) => (
                                        <option key={dept.id} value={dept.id}>
                                            {dept.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Designation *
                                </label>
                                <input
                                    name="designation"
                                    required
                                    value={formData.designation}
                                    onChange={handleChange}
                                    placeholder="e.g. Software Engineer"
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Shift Policy
                                </label>
                                <select
                                    name="shiftId"
                                    value={formData.shiftId}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                    <option value="">Default from Timezone</option>
                                    {shifts.map((shift) => (
                                        <option key={shift.id} value={shift.id}>
                                            {shift.name} ({shift.timeZone})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Shift / Fallback Timezone *
                                </label>
                                <select
                                    name="timezone"
                                    required
                                    disabled={isCreateShiftLocked}
                                    value={formData.timezone}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                                {isCreateShiftLocked && (
                                    <p className="text-xs text-slate-500 mt-1">
                                        Governed by the selected shift policy.
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Phone
                                </label>
                                <input
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Salary
                                </label>
                                <input
                                    name="salary"
                                    type="number"
                                    min={0}
                                    value={formData.salary}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Joining Date
                                </label>
                                <input
                                    name="joiningDate"
                                    type="date"
                                    value={formData.joiningDate}
                                    onChange={handleChange}
                                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
                            >
                                {submitting ? "Creating..." : "Create Employee"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-900">
                        {onlyInactive ? "Former Employees" : "Employees"}
                    </h2>
                </div>
                {loading ? (
                    <p className="p-6 text-sm text-slate-500">Loading employees...</p>
                ) : filteredEmployees.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">
                        {searchQuery.trim()
                            ? "No matching employees found."
                            : onlyInactive
                                ? "No inactive (former) employees found."
                                : "No active employees found."}
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                                    <th className="py-3 px-6">Name</th>
                                    <th className="py-3 px-6">Email</th>
                                    <th className="py-3 px-6">Department</th>
                                    <th className="py-3 px-6">Designation</th>
                                    <th className="py-3 px-6">Shift / TZ</th>
                                    <th className="py-3 px-6">Status</th>
                                    <th className="py-3 px-6 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-sm">
                                {filteredEmployees.map((emp) => (
                                    <tr key={emp.id} className="hover:bg-slate-50">
                                        <td className="py-3.5 px-6 font-medium text-slate-900">
                                            {emp.firstName} {emp.lastName}
                                        </td>
                                        <td className="py-3.5 px-6 text-slate-600">{emp.email}</td>
                                        <td className="py-3.5 px-6 text-slate-700">
                                            {emp.department?.name}
                                        </td>
                                        <td className="py-3.5 px-6 text-slate-700">
                                            {emp.designation}
                                        </td>
                                        <td className="py-3.5 px-6 text-slate-600">
                                            <div className="font-medium text-slate-800">
                                                {emp.shift?.name ?? "Default"}
                                            </div>
                                            <div className="text-xs text-slate-400">
                                                {emp.shift?.timeZone ?? emp.timezone}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-6">
                                            <span
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${emp.status === "Active"
                                                    ? "bg-emerald-100 text-emerald-700"
                                                    : "bg-slate-200 text-slate-600"
                                                    }`}
                                            >
                                                {emp.status}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-6 text-right space-x-3 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => setViewingEmployee(emp)}
                                                className="text-slate-700 hover:underline font-medium cursor-pointer"
                                            >
                                                View
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(emp)}
                                                className="text-blue-600 hover:underline font-medium cursor-pointer"
                                            >
                                                Edit
                                            </button>
                                            {emp.status === "Active" && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeactivate(emp.id)}
                                                    className="text-red-600 hover:underline font-medium cursor-pointer"
                                                >
                                                    Deactivate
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

            {viewingEmployee && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-5">
                        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                            <div>
                                <h3 className="text-base font-semibold text-slate-900">
                                    {viewingEmployee.firstName} {viewingEmployee.lastName}
                                </h3>
                                <p className="text-xs text-slate-500">
                                    {viewingEmployee.email}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setViewingEmployee(null)}
                                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                                ✕
                            </button>
                        </div>

                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Department</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.department?.name ?? "—"}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Designation</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.designation || "—"}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Status</dt>
                                <dd className="mt-0.5">
                                    <span
                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${viewingEmployee.status === "Active"
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-slate-200 text-slate-600"
                                            }`}
                                    >
                                        {viewingEmployee.status}
                                    </span>
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Phone</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.phone || "—"}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Shift Policy</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.shift?.name ?? "Default from Timezone"}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">
                                    Effective / Fallback Timezone
                                </dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.shift?.timeZone ?? viewingEmployee.timezone}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Joining Date</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {formatJoiningDate(viewingEmployee.joiningDate)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Salary</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {formatSalary(viewingEmployee.salary)}
                                </dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="text-xs font-medium text-slate-500">Employee ID</dt>
                                <dd className="mt-0.5 font-mono text-xs text-slate-700 break-all">
                                    {viewingEmployee.id}
                                </dd>
                            </div>
                        </dl>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setViewingEmployee(null)}
                                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => openEditModal(viewingEmployee)}
                                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                            >
                                Edit Employee
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {editingEmployee && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                        onSubmit={handleEditSubmit}
                        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                            <div>
                                <h3 className="text-base font-semibold text-slate-900">
                                    Edit {editingEmployee.firstName} {editingEmployee.lastName}
                                </h3>
                                <p className="text-xs text-slate-500">
                                    {editingEmployee.email}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingEmployee(null)}
                                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    First Name *
                                </label>
                                <input
                                    name="firstName"
                                    required
                                    value={editForm.firstName}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Last Name *
                                </label>
                                <input
                                    name="lastName"
                                    required
                                    value={editForm.lastName}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Department *
                                </label>
                                <select
                                    name="departmentId"
                                    required
                                    value={editForm.departmentId}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                    {departments.map((dept) => (
                                        <option key={dept.id} value={dept.id}>
                                            {dept.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Designation *
                                </label>
                                <input
                                    name="designation"
                                    required
                                    value={editForm.designation}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Shift Policy
                                </label>
                                <select
                                    name="shiftId"
                                    value={editForm.shiftId}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                    <option value="">Default from Timezone</option>
                                    {shifts.map((shift) => (
                                        <option key={shift.id} value={shift.id}>
                                            {shift.name} ({shift.timeZone})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Shift / Fallback Timezone *
                                </label>
                                <select
                                    name="timezone"
                                    required
                                    disabled={isEditShiftLocked}
                                    value={editForm.timezone}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                                {isEditShiftLocked && (
                                    <p className="text-xs text-slate-500 mt-1">
                                        Governed by the selected shift policy.
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Phone
                                </label>
                                <input
                                    name="phone"
                                    value={editForm.phone}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Status
                                </label>
                                <select
                                    name="status"
                                    value={editForm.status}
                                    onChange={handleEditChange}
                                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                                >
                                    <option value="Active">Active</option>
                                    <option value="Inactive">Inactive</option>
                                </select>
                            </div>
                        </div>

                        <p className="text-xs text-slate-500">
                            Changes apply to future attendance evaluations; locked history is preserved.
                        </p>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditingEmployee(null)}
                                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingEdit}
                                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg cursor-pointer"
                            >
                                {savingEdit ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}