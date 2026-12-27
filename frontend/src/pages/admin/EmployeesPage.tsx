import { useEffect, useState, type ChangeEvent, type SubmitEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

interface Department {
    id: string;
    name: string;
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
    department: {
        id: string;
        name: string;
    };
}

export default function EmployeesPage() {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [includeInactive, setIncludeInactive] = useState<boolean>(false);
    const [loading, setLoading] = useState<boolean>(true);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [showForm, setShowForm] = useState<boolean>(false);

    const [formData, setFormData] = useState({
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        phone: "",
        designation: "",
        salary: "",
        joiningDate: "",
        departmentId: "",
    });

    const fetchEmployees = async () => {
        try {
            setLoading(true);
            const empRes = await api.get(
                `/employees?includeInactive=${includeInactive}`
            );
            setEmployees(empRes.data.employees);
        } catch {
            toast.error("Failed to load employees.");
        } finally {
            setLoading(false);
        }
    };

    const fetchDepartments = async () => {
        try {
            const deptRes = await api.get("/departments");
            setDepartments(deptRes.data.departments);
        } catch {
            toast.error("Failed to load departments.");
        }
    };

    useEffect(() => {
        fetchEmployees();
    }, [includeInactive]);

    useEffect(() => {
        fetchDepartments();
    }, []);

    const handleChange = (
        e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setSubmitting(true);
            await api.post("/employees", {
                ...formData,
                salary: formData.salary ? Number(formData.salary) : undefined,
            });

            toast.success("Employee and user account created!");
            setFormData({
                firstName: "",
                lastName: "",
                email: "",
                password: "",
                phone: "",
                designation: "",
                salary: "",
                joiningDate: "",
                departmentId: "",
            });
            setShowForm(false);
            fetchEmployees();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(
                    error.response?.data?.message || "Failed to create employee."
                );
            } else {
                toast.error("An unexpected error occurred.");
            }
        } finally {
            setSubmitting(false);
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
            fetchEmployees();
        } catch (error) {
            if (axios.isAxiosError(error)) {
                toast.error(error.response?.data?.message || "Failed to deactivate.");
            }
        }
    };

    return (
        <div className="space-y-6">
            <ToastContainer/>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={includeInactive}
                        onChange={(e) => setIncludeInactive(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Show inactive (former) employees</span>
                </label>

                <button
                    type="button"
                    onClick={() => setShowForm((prev) => !prev)}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition cursor-pointer"
                >
                    {showForm ? "Close Form" : "+ Create Employee"}
                </button>
            </div>

            {showForm && (
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h2 className="text-base font-semibold text-slate-900 mb-4">
                        Create Employee & Login Account
                    </h2>
                    <form
                        onSubmit={handleSubmit}
                        className="grid grid-cols-1 md:grid-cols-3 gap-4"
                    >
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

                        <div className="md:col-span-3 flex justify-end pt-2">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
                            >
                                {submitting ? "Creating..." : "Create Employee"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-900">Employees</h2>
                </div>
                {loading ? (
                    <p className="p-6 text-sm text-slate-500">Loading employees...</p>
                ) : employees.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">No employees found.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                                    <th className="py-3 px-6">Name</th>
                                    <th className="py-3 px-6">Email</th>
                                    <th className="py-3 px-6">Department</th>
                                    <th className="py-3 px-6">Designation</th>
                                    <th className="py-3 px-6">Status</th>
                                    <th className="py-3 px-6 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-sm">
                                {employees.map((emp) => (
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
                                        <td className="py-3.5 px-6 text-right">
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
        </div>
    );
}
