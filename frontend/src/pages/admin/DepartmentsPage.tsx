import { useEffect, useMemo, useState, type FormEvent } from "react";
import axios from "axios";
import { toast, ToastContainer } from "react-toastify";
import api from "../../api/axios";

interface Department {
  id: string;
  name: string;
  description: string | null;
  _count?: {
    employees: number;
  };
}

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState<string>("");
  const [description, setDescription] = useState<string>("");

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const res = await api.get("/departments");
      setDepartments(res.data.departments ?? []);
    } catch {
      toast.error("Failed to load departments.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDepartments();
  }, []);

  const filteredDepartments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((dept) => {
      const deptName = dept.name.toLowerCase();
      const deptDesc = (dept.description ?? "").toLowerCase();
      return deptName.includes(q) || deptDesc.includes(q);
    });
  }, [departments, searchQuery]);

  const openCreateModal = () => {
    setEditingDept(null);
    setName("");
    setDescription("");
    setIsModalOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setDescription(dept.description || "");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingDept(null);
    setName("");
    setDescription("");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName) {
      toast.error("Department name is required.");
      return;
    }

    try {
      setSubmitting(true);
      if (editingDept) {
        await api.put(`/departments/${editingDept.id}`, {
          name: trimmedName,
          description: trimmedDesc,
        });
        toast.success("Department updated successfully.");
      } else {
        await api.post("/departments", {
          name: trimmedName,
          description: trimmedDesc,
        });
        toast.success("Department created successfully.");
      }
      setIsModalOpen(false);
      setEditingDept(null);
      setName("");
      setDescription("");
      void fetchDepartments();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || "Operation failed.");
      } else {
        toast.error("An unexpected error occurred.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this department?")) {
      return;
    }

    try {
      await api.delete(`/departments/${id}`);
      toast.success("Department deleted.");
      setDepartments((prev) => prev.filter((d) => d.id !== id));
    } catch (error) {
      if (axios.isAxiosError(error)) {
        toast.error(error.response?.data?.message || "Failed to delete department.");
      }
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Departments</h1>
          <p className="text-sm text-slate-500">
            Manage organizational departments and assigned employee counts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or description..."
            aria-label="Search departments"
            className="w-60 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition cursor-pointer"
          >
            + Add Department
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            All Departments
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading departments...</p>
        ) : filteredDepartments.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {searchQuery.trim()
              ? "No matching departments found."
              : "No departments found."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Name</th>
                  <th className="py-3 px-6">Description</th>
                  <th className="py-3 px-6">Active Employees</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredDepartments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6 font-medium text-slate-900">
                      {dept.name}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600">
                      {dept.description || "—"}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {dept._count?.employees ?? 0}
                    </td>
                    <td className="py-3.5 px-6 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(dept)}
                        className="text-blue-600 hover:underline font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(dept.id)}
                        className="text-red-600 hover:underline font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingDept ? "Edit department modal" : "Add department modal"}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingDept ? "Edit Department" : "Add New Department"}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingDept
                    ? `Updating ${editingDept.name}`
                    : "Create a department for grouping employees."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Department Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Engineering"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional description"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition cursor-pointer"
              >
                {submitting
                  ? "Saving..."
                  : editingDept
                    ? "Update"
                    : "Create Department"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}