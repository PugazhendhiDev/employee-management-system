import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import api from '../../api/axios';
import { TIMEZONE_OPTIONS } from '../../utils/attendance-time';

interface Branch {
  id: string;
  name: string;
  city: string | null;
  timezone: string;
  isActive: boolean;
  _count?: {
    users: number;
    employees: number;
    departments: number;
  };
}

interface BranchFormState {
  name: string;
  city: string;
  timezone: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

const INITIAL_FORM: BranchFormState = {
  name: '',
  city: 'Chennai',
  timezone: 'Asia/Kolkata',
  adminName: '',
  adminEmail: '',
  adminPassword: '',
};

function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<BranchFormState>(INITIAL_FORM);

  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    city: '',
    timezone: 'Asia/Kolkata',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchBranches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get<{ branches: Branch[] }>('/branches');
      setBranches(res.data?.branches ?? []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load branches.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBranches();
  }, [fetchBranches]);

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.city ?? '').toLowerCase().includes(q) ||
        b.timezone.toLowerCase().includes(q)
    );
  }, [branches, searchQuery]);

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/branches', {
        name: form.name.trim(),
        city: form.city.trim() || undefined,
        timezone: form.timezone,
        ...(form.adminEmail.trim()
          ? {
              adminName: form.adminName.trim() || undefined,
              adminEmail: form.adminEmail.trim(),
              adminPassword: form.adminPassword || undefined,
            }
          : {}),
      });
      toast.success('Branch created.');
      setCreateOpen(false);
      setForm(INITIAL_FORM);
      await fetchBranches();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to create branch.'));
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (branch: Branch) => {
    setEditingBranch(branch);
    setEditForm({
      name: branch.name,
      city: branch.city ?? '',
      timezone: branch.timezone || 'Asia/Kolkata',
    });
  };

  const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingBranch) return;
    try {
      setSavingEdit(true);
      await api.patch(`/branches/${editingBranch.id}`, {
        name: editForm.name.trim(),
        city: editForm.city.trim() || null,
        timezone: editForm.timezone,
      });
      toast.success('Branch updated.');
      setEditingBranch(null);
      await fetchBranches();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update branch.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (branch: Branch) => {
    const nextActive = !branch.isActive;
    if (
      !window.confirm(
        `${nextActive ? 'Activate' : 'Suspend'} branch "${branch.name}"?`
      )
    ) {
      return;
    }

    try {
      setTogglingId(branch.id);
      await api.patch(`/branches/${branch.id}/status`, { isActive: nextActive });
      toast.success(`Branch ${nextActive ? 'activated' : 'suspended'}.`);
      await fetchBranches();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update branch status.'));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Branches</h1>
          <p className="text-sm text-slate-500">
            Manage organization branches, timezones, and optional branch admins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, city, timezone..."
            aria-label="Search branches"
            className="w-64 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition cursor-pointer"
          >
            + Add Branch
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading branches...</p>
        ) : filteredBranches.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {searchQuery.trim()
              ? 'No matching branches found.'
              : 'No branches found for this organization.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                  <th className="py-3 px-6">Branch</th>
                  <th className="py-3 px-6">City</th>
                  <th className="py-3 px-6">Timezone</th>
                  <th className="py-3 px-6">Employees</th>
                  <th className="py-3 px-6">Users</th>
                  <th className="py-3 px-6">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredBranches.map((branch) => (
                  <tr key={branch.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-6 font-medium text-slate-900">
                      {branch.name}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600">
                      {branch.city || '—'}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600">
                      {branch.timezone}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {branch._count?.employees ?? 0}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 tabular-nums">
                      {branch._count?.users ?? 0}
                    </td>
                    <td className="py-3.5 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          branch.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {branch.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(branch)}
                        className="text-blue-600 hover:underline font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={togglingId === branch.id}
                        onClick={() => void handleToggleStatus(branch)}
                        className="text-slate-700 hover:underline font-medium disabled:opacity-50 cursor-pointer"
                      >
                        {branch.isActive ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Create Branch
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Branch Name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white sm:col-span-2"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <input
                placeholder="Branch Admin Name (optional)"
                value={form.adminName}
                onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                placeholder="Branch Admin Email (optional)"
                value={form.adminEmail}
                onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                minLength={6}
                placeholder="Branch Admin Password (if assigning)"
                value={form.adminPassword}
                onChange={(e) =>
                  setForm({ ...form, adminPassword: e.target.value })
                }
                className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg sm:col-span-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg cursor-pointer"
              >
                {saving ? 'Creating...' : 'Create Branch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleEditSubmit}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Edit {editingBranch.name}
            </h2>
            <div className="space-y-3">
              <input
                required
                placeholder="Branch Name *"
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({ ...editForm, name: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                placeholder="City"
                value={editForm.city}
                onChange={(e) =>
                  setEditForm({ ...editForm, city: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={editForm.timezone}
                onChange={(e) =>
                  setEditForm({ ...editForm, timezone: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingBranch(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}