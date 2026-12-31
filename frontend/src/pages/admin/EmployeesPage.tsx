import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";
import { TIMEZONE_OPTIONS } from "../../utils/attendance-time";

type UserRole = "User" | "BranchAdmin" | "OrgAdmin";

interface Department {
    id: string;
    name: string;
    branchId?: string | null;
    branch?: {
        id: string;
        name: string;
        city?: string | null;
    } | null;
}

interface Branch {
    id: string;
    name: string;
    city?: string | null;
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
    user?: {
        id: string;
        role: UserRole;
        isActive?: boolean;
    } | null;
    role?: UserRole;
    branchId?: string | null;
    branch?: {
        id: string;
        name: string;
        city?: string | null;
    } | null;
    shiftId?: string | null;
    shift?: {
        id: string;
        name: string;
        timeZone: string;
    } | null;
    department: {
        id: string;
        name: string;
        branchId?: string | null;
    };
}

interface CurrentUser {
    role?: string;
    organizationId?: string | null;
    branchId?: string | null;
}

const EMPTY_CREATE_FORM = {
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role: "User" as UserRole,
    phone: "",
    designation: "",
    salary: "",
    joiningDate: "",
    branchId: "",
    departmentId: "",
    timezone: "Asia/Kolkata",
    shiftId: "",
};

function getEmployeeRole(emp: Employee): UserRole {
    return emp.user?.role ?? emp.role ?? "User";
}

function getDepartmentBranchId(dept: Department): string | null {
    return dept.branchId ?? dept.branch?.id ?? null;
}

function getDepartmentsForBranch(
    departments: Department[],
    branchId: string | null | undefined
): Department[] {
    return departments.filter((dept) => {
        const deptBranchId = getDepartmentBranchId(dept);
        if (!deptBranchId) return true; // Org-wide department
        return Boolean(branchId) && deptBranchId === branchId;
    });
}

function getRoleBadgeStyle(role: UserRole): string {
    switch (role) {
        case "OrgAdmin":
            return "bg-purple-100 text-purple-700";
        case "BranchAdmin":
            return "bg-amber-100 text-amber-800";
        default:
            return "bg-slate-100 text-slate-700";
    }
}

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
    const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [selectedBranchId, setSelectedBranchId] = useState<string>("");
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
        role: "User" as UserRole,
        phone: "",
        designation: "",
        branchId: "",
        departmentId: "",
        timezone: "Asia/Kolkata",
        shiftId: "",
        status: "Active" as "Active" | "Inactive",
    });

    const [formData, setFormData] = useState(EMPTY_CREATE_FORM);

    const isOrgAdmin = currentUser?.role === "OrgAdmin";
    const isBranchAdmin = currentUser?.role === "BranchAdmin";

    const effectiveBranchFilter = useMemo(() => {
        if (isBranchAdmin) {
            return currentUser?.branchId ?? undefined;
        }
        return selectedBranchId || undefined;
    }, [isBranchAdmin, currentUser?.branchId, selectedBranchId]);

    const createTargetBranchId = useMemo(() => {
        if (isBranchAdmin) return currentUser?.branchId ?? "";
        if (formData.role === "OrgAdmin") return "";
        return formData.branchId || selectedBranchId || "";
    }, [isBranchAdmin, currentUser?.branchId, formData.role, formData.branchId, selectedBranchId]);

    const createDepartments = useMemo(
        () => getDepartmentsForBranch(departments, createTargetBranchId),
        [departments, createTargetBranchId]
    );

    const editTargetBranchId = useMemo(() => {
        if (isBranchAdmin) return currentUser?.branchId ?? "";
        if (editForm.role === "OrgAdmin") return "";
        return editForm.branchId || "";
    }, [isBranchAdmin, currentUser?.branchId, editForm.role, editForm.branchId]);

    const editDepartments = useMemo(() => {
        const scoped = getDepartmentsForBranch(departments, editTargetBranchId);
        if (
            editingEmployee?.department?.id &&
            editingEmployee.department.id === editForm.departmentId &&
            !scoped.some((d) => d.id === editingEmployee.department.id)
        ) {
            return [editingEmployee.department, ...scoped];
        }
        return scoped;
    }, [departments, editTargetBranchId, editingEmployee, editForm.departmentId]);

    const fetchCurrentUser = useCallback(async () => {
        try {
            const res = await api.get("/auth/verify");
            setCurrentUser(res.data?.user ?? null);
        } catch {
            setCurrentUser(null);
        }
    }, []);

    const fetchEmployees = useCallback(async (showInactive: boolean, branchId?: string) => {
        try {
            setLoading(true);
            const empRes = await api.get("/employees", {
                params: {
                    includeInactive: showInactive,
                    ...(branchId ? { branchId } : {}),
                },
            });
            setEmployees(empRes.data.employees ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load employees."));
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchBranches = useCallback(async () => {
        try {
            const branchRes = await api.get("/branches");
            setBranches(branchRes.data.branches ?? []);
        } catch {
            setBranches([]);
        }
    }, []);

    const fetchDepartments = useCallback(async () => {
        try {
            const deptRes = await api.get("/departments");
            setDepartments(deptRes.data.departments ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load departments."));
        }
    }, []);

    const fetchShifts = useCallback(async () => {
        try {
            const shiftRes = await api.get("/shifts");
            setShifts(shiftRes.data.shifts ?? []);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to load shifts."));
        }
    }, []);

    useEffect(() => {
        void fetchCurrentUser();
    }, [fetchCurrentUser]);

    useEffect(() => {
        void fetchEmployees(onlyInactive, effectiveBranchFilter);
    }, [fetchEmployees, onlyInactive, effectiveBranchFilter]);

    useEffect(() => {
        void fetchDepartments();
        void fetchShifts();
        if (isOrgAdmin) {
            void fetchBranches();
        }
    }, [fetchDepartments, fetchShifts, fetchBranches, isOrgAdmin]);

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

        if (name === "role" && value === "OrgAdmin") {
            setFormData((prev) => {
                const nextDepts = getDepartmentsForBranch(departments, "");
                const keepDept = nextDepts.some((d) => d.id === prev.departmentId);
                return {
                    ...prev,
                    role: "OrgAdmin",
                    branchId: "",
                    departmentId: keepDept ? prev.departmentId : "",
                };
            });
            return;
        }

        if (name === "branchId") {
            setFormData((prev) => {
                const nextDepts = getDepartmentsForBranch(departments, value);
                const keepDept = nextDepts.some((d) => d.id === prev.departmentId);
                return {
                    ...prev,
                    branchId: value,
                    departmentId: keepDept ? prev.departmentId : "",
                };
            });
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

        const roleToSend: UserRole = isOrgAdmin ? formData.role : "User";
        const branchIdToSend = isBranchAdmin
            ? currentUser?.branchId || undefined
            : roleToSend === "OrgAdmin"
                ? undefined
                : formData.branchId || selectedBranchId || undefined;

        if (roleToSend === "BranchAdmin" && !branchIdToSend) {
            toast.error("Please select a branch for a Branch Admin.");
            return;
        }

        try {
            setSubmitting(true);

            const res = await api.post("/employees", {
                firstName: formData.firstName.trim(),
                lastName: formData.lastName.trim(),
                email: formData.email.trim(),
                password: formData.password,
                role: roleToSend,
                phone: formData.phone.trim() || undefined,
                designation: formData.designation.trim(),
                salary: formData.salary ? Number(formData.salary) : undefined,
                joiningDate: formData.joiningDate || undefined,
                branchId: branchIdToSend,
                departmentId: formData.departmentId,
                timezone: formData.timezone.trim(),
                shiftId: formData.shiftId || undefined,
            });

            toast.success(res.data?.message || "Employee and user account created!");
            setFormData(EMPTY_CREATE_FORM);
            setShowCreateModal(false);
            void fetchEmployees(onlyInactive, effectiveBranchFilter);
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
        const resolvedBranchId = emp.branchId ?? emp.branch?.id ?? "";
        setEditingEmployee(emp);
        setEditForm({
            firstName: emp.firstName,
            lastName: emp.lastName,
            role: getEmployeeRole(emp),
            phone: emp.phone ?? "",
            designation: emp.designation,
            branchId: resolvedBranchId,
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

        if (name === "role" && value === "OrgAdmin") {
            setEditForm((prev) => {
                const nextDepts = getDepartmentsForBranch(departments, "");
                const keepDept = nextDepts.some((d) => d.id === prev.departmentId);
                return {
                    ...prev,
                    role: "OrgAdmin",
                    branchId: "",
                    departmentId: keepDept ? prev.departmentId : "",
                };
            });
            return;
        }

        if (name === "branchId") {
            setEditForm((prev) => {
                const nextDepts = getDepartmentsForBranch(departments, value);
                const keepDept = nextDepts.some((d) => d.id === prev.departmentId);
                return {
                    ...prev,
                    branchId: value,
                    departmentId: keepDept ? prev.departmentId : "",
                };
            });
            return;
        }

        setEditForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!editingEmployee) return;

        const branchIdToSend = isBranchAdmin
            ? undefined
            : editForm.role === "OrgAdmin"
                ? null
                : editForm.branchId || null;

        if (isOrgAdmin && editForm.role === "BranchAdmin" && !branchIdToSend) {
            toast.error("Please select a branch for a Branch Admin.");
            return;
        }

        try {
            setSavingEdit(true);

            const previousBranchId = editingEmployee.branchId ?? editingEmployee.branch?.id ?? null;
            const previousShiftId = editingEmployee.shiftId ?? editingEmployee.shift?.id ?? null;
            const previousTimezone = editingEmployee.shift?.timeZone ?? editingEmployee.timezone;
            const previousRole = getEmployeeRole(editingEmployee);
            const nextShiftId = editForm.shiftId || null;
            const nextTimezone = editForm.timezone.trim();

            const branchChanged =
                branchIdToSend !== undefined && branchIdToSend !== previousBranchId;
            const shiftOrTzChanged =
                nextShiftId !== previousShiftId || nextTimezone !== previousTimezone;
            const statusChanged = editForm.status !== editingEmployee.status;
            const roleChanged = isOrgAdmin && editForm.role !== previousRole;

            const res = await api.patch(`/employees/${editingEmployee.id}`, {
                firstName: editForm.firstName.trim(),
                lastName: editForm.lastName.trim(),
                ...(isOrgAdmin ? { role: editForm.role } : {}),
                phone: editForm.phone.trim() || null,
                designation: editForm.designation.trim(),
                ...(branchIdToSend !== undefined ? { branchId: branchIdToSend } : {}),
                departmentId: editForm.departmentId,
                timezone: nextTimezone,
                shiftId: nextShiftId,
                status: editForm.status,
            });

            const changes: string[] = [];
            if (roleChanged) changes.push("role");
            if (branchChanged) changes.push("branch");
            if (shiftOrTzChanged) changes.push("shift & timezone");
            if (statusChanged) changes.push("status");

            const fallbackMessage =
                changes.length > 0
                    ? `Employee ${changes.join(", ")} updated.`
                    : "Employee details updated.";

            toast.success(res.data?.message || fallbackMessage);
            setEditingEmployee(null);
            void fetchEmployees(onlyInactive, effectiveBranchFilter);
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
            const res = await api.delete(`/employees/${id}`);
            toast.success(res.data?.message || "Employee deactivated.");
            if (viewingEmployee?.id === id) {
                setViewingEmployee(null);
            }
            void fetchEmployees(onlyInactive, effectiveBranchFilter);
        } catch (error) {
            toast.error(getErrorMessage(error, "Failed to deactivate."));
        }
    };

    const isCreateShiftLocked = Boolean(formData.shiftId);
    const isEditShiftLocked = Boolean(editForm.shiftId);
    const isCreateBranchRequired = isOrgAdmin && formData.role === "BranchAdmin";
    const isEditBranchRequired = isOrgAdmin && editForm.role === "BranchAdmin";

    return (
        <div className="min-w-0 space-y-5">
            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name or email..."
                        aria-label="Search employees by name or email"
                        className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />

                    {isOrgAdmin && branches.length > 0 && (
                        <select
                            value={selectedBranchId}
                            onChange={(e) => setSelectedBranchId(e.target.value)}
                            aria-label="Filter employees by branch"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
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
                        <span className="inline-flex items-center rounded-md bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap">
                            Branch Scoped
                        </span>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 whitespace-nowrap">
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
                        const initialBranchId = isBranchAdmin
                            ? currentUser?.branchId ?? ""
                            : selectedBranchId;
                        const initialDepts = getDepartmentsForBranch(departments, initialBranchId);
                        setFormData({
                            ...EMPTY_CREATE_FORM,
                            branchId: initialBranchId,
                            departmentId:
                                initialDepts.length === 1 ? initialDepts[0].id : "",
                        });
                        setShowCreateModal(true);
                    }}
                    className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition hover:bg-blue-700"
                >
                    + Create Employee
                </button>
            </div>

            {showCreateModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Create employee modal"
                >
                    <form
                        onSubmit={handleSubmit}
                        className="my-auto w-full max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
                    >
                        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    Create Employee & Login Account
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Provision a new employee profile and login account.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                className="cursor-pointer text-sm text-slate-500 hover:text-slate-800"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    First Name *
                                </label>
                                <input
                                    name="firstName"
                                    required
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Last Name *
                                </label>
                                <input
                                    name="lastName"
                                    required
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Email (Login ID) *
                                </label>
                                <input
                                    name="email"
                                    type="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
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
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            {isOrgAdmin && (
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700">
                                        Account Role *
                                    </label>
                                    <select
                                        name="role"
                                        value={formData.role}
                                        onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
                                    >
                                        <option value="User">Employee (User)</option>
                                        <option value="BranchAdmin">Branch Admin</option>
                                        <option value="OrgAdmin">Org Admin</option>
                                    </select>
                                </div>
                            )}

                            {isOrgAdmin && branches.length > 0 && formData.role !== "OrgAdmin" && (
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700">
                                        Branch {isCreateBranchRequired ? "*" : ""}
                                    </label>
                                    <select
                                        name="branchId"
                                        required={isCreateBranchRequired}
                                        value={formData.branchId}
                                        onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
                                    >
                                        <option value="">
                                            {isCreateBranchRequired ? "Select branch" : "Default / Unassigned"}
                                        </option>
                                        {branches.map((branch) => (
                                            <option key={branch.id} value={branch.id}>
                                                {branch.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Department *
                                </label>
                                <select
                                    name="departmentId"
                                    required
                                    value={formData.departmentId}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
                                >
                                    <option value="" disabled>
                                        Select department
                                    </option>
                                    {createDepartments.map((dept) => (
                                        <option key={dept.id} value={dept.id}>
                                            {dept.name}
                                            {!getDepartmentBranchId(dept) ? " (Org-wide)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Designation *
                                </label>
                                <input
                                    name="designation"
                                    required
                                    value={formData.designation}
                                    onChange={handleChange}
                                    placeholder="e.g. Software Engineer"
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Shift Policy
                                </label>
                                <select
                                    name="shiftId"
                                    value={formData.shiftId}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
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
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Shift / Fallback Timezone *
                                </label>
                                <select
                                    name="timezone"
                                    required
                                    disabled={isCreateShiftLocked}
                                    value={formData.timezone}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                                {isCreateShiftLocked && (
                                    <p className="mt-1 text-xs text-slate-500">
                                        Governed by the selected shift policy.
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Phone
                                </label>
                                <input
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Salary
                                </label>
                                <input
                                    name="salary"
                                    type="number"
                                    min={0}
                                    value={formData.salary}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700">
                                    Joining Date
                                </label>
                                <input
                                    name="joiningDate"
                                    type="date"
                                    value={formData.joiningDate}
                                    onChange={handleChange}
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                            <button
                                type="button"
                                onClick={closeCreateModal}
                                className="cursor-pointer rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:bg-blue-400"
                            >
                                {submitting ? "Creating..." : "Create Employee"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                    <h2 className="text-base font-semibold text-slate-900">
                        {onlyInactive ? "Former Employees" : "Employees"}
                    </h2>
                    <span className="text-xs text-slate-500">
                        {filteredEmployees.length} {filteredEmployees.length === 1 ? "record" : "records"}
                    </span>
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
                    <div className="w-full overflow-x-auto">
                        <table className="w-full min-w-[860px] border-collapse text-left">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-3 py-3">Email</th>
                                    <th className="px-3 py-3">Role</th>
                                    <th className="px-3 py-3">Branch</th>
                                    <th className="px-3 py-3">Department</th>
                                    <th className="px-3 py-3">Designation</th>
                                    <th className="px-3 py-3">Shift / TZ</th>
                                    <th className="px-3 py-3">Status</th>
                                    <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-sm">
                                {filteredEmployees.map((emp) => {
                                    const role = getEmployeeRole(emp);
                                    return (
                                        <tr key={emp.id} className="transition hover:bg-slate-50">
                                            <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                                                {emp.firstName} {emp.lastName}
                                            </td>
                                            <td className="max-w-[200px] truncate px-3 py-3 text-slate-600" title={emp.email}>
                                                {emp.email}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap">
                                                <span
                                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getRoleBadgeStyle(role)}`}
                                                >
                                                    {role}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                                                {emp.branch?.name ?? "—"}
                                            </td>
                                            <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                                                {emp.department?.name}
                                            </td>
                                            <td className="max-w-[160px] truncate px-3 py-3 text-slate-700" title={emp.designation}>
                                                {emp.designation}
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                                <div className="font-medium text-slate-800">
                                                    {emp.shift?.name ?? "Default"}
                                                </div>
                                                <div className="text-xs text-slate-400">
                                                    {emp.shift?.timeZone ?? emp.timezone}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap">
                                                <span
                                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${emp.status === "Active"
                                                        ? "bg-emerald-100 text-emerald-700"
                                                        : "bg-slate-200 text-slate-600"
                                                        }`}
                                                >
                                                    {emp.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-3 text-xs font-medium">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingEmployee(emp)}
                                                        className="cursor-pointer text-slate-700 hover:underline"
                                                    >
                                                        View
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(emp)}
                                                        className="cursor-pointer text-blue-600 hover:underline"
                                                    >
                                                        Edit
                                                    </button>
                                                    {emp.status === "Active" && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeactivate(emp.id)}
                                                            className="cursor-pointer text-red-600 hover:underline"
                                                        >
                                                            Deactivate
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {viewingEmployee && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-lg space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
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
                                className="cursor-pointer text-sm text-slate-500 hover:text-slate-800"
                            >
                                ✕
                            </button>
                        </div>

                        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Account Role</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {getEmployeeRole(viewingEmployee)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500">Branch</dt>
                                <dd className="mt-0.5 text-slate-900">
                                    {viewingEmployee.branch?.name ?? "—"}
                                </dd>
                            </div>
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
                                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${viewingEmployee.status === "Active"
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
                                <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">
                                    {viewingEmployee.id}
                                </dd>
                            </div>
                        </dl>

                        <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                            <button
                                type="button"
                                onClick={() => setViewingEmployee(null)}
                                className="cursor-pointer rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => openEditModal(viewingEmployee)}
                                className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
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
                        className="w-full max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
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
                                className="cursor-pointer text-sm text-slate-500 hover:text-slate-800"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    First Name *
                                </label>
                                <input
                                    name="firstName"
                                    required
                                    value={editForm.firstName}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Last Name *
                                </label>
                                <input
                                    name="lastName"
                                    required
                                    value={editForm.lastName}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            {isOrgAdmin && (
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-700">
                                        Account Role *
                                    </label>
                                    <select
                                        name="role"
                                        value={editForm.role}
                                        onChange={handleEditChange}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="User">Employee (User)</option>
                                        <option value="BranchAdmin">Branch Admin</option>
                                        <option value="OrgAdmin">Org Admin</option>
                                    </select>
                                </div>
                            )}
                            {isOrgAdmin && branches.length > 0 && editForm.role !== "OrgAdmin" && (
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-700">
                                        Branch {isEditBranchRequired ? "*" : ""}
                                    </label>
                                    <select
                                        name="branchId"
                                        required={isEditBranchRequired}
                                        value={editForm.branchId}
                                        onChange={handleEditChange}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="">
                                            {isEditBranchRequired ? "Select branch" : "Default / Unassigned"}
                                        </option>
                                        {branches.map((branch) => (
                                            <option key={branch.id} value={branch.id}>
                                                {branch.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Department *
                                </label>
                                <select
                                    name="departmentId"
                                    required
                                    value={editForm.departmentId}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    {editDepartments.map((dept) => (
                                        <option key={dept.id} value={dept.id}>
                                            {dept.name}
                                            {!getDepartmentBranchId(dept) ? " (Org-wide)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Designation *
                                </label>
                                <input
                                    name="designation"
                                    required
                                    value={editForm.designation}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Shift Policy
                                </label>
                                <select
                                    name="shiftId"
                                    value={editForm.shiftId}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Shift / Fallback Timezone *
                                </label>
                                <select
                                    name="timezone"
                                    required
                                    disabled={isEditShiftLocked}
                                    value={editForm.timezone}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                                {isEditShiftLocked && (
                                    <p className="mt-1 text-xs text-slate-500">
                                        Governed by the selected shift policy.
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Phone
                                </label>
                                <input
                                    name="phone"
                                    value={editForm.phone}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">
                                    Status
                                </label>
                                <select
                                    name="status"
                                    value={editForm.status}
                                    onChange={handleEditChange}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                                className="cursor-pointer rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingEdit}
                                className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:bg-blue-400"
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