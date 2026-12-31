import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import {
  fetchOrganizations,
  createOrganization,
  setOrganizationStatus,
  createOrganizationBranch,
  setBranchStatus,
  type PlatformOrganization,
  type CreateOrganizationPayload,
} from '../../api/platform';
import { TIMEZONE_OPTIONS } from '../../utils/attendance-time';

const INITIAL_ORG_FORM: CreateOrganizationPayload = {
  name: '',
  slug: '',
  branchName: 'Headquarters',
  city: 'Chennai',
  timezone: 'Asia/Kolkata',
  adminName: '',
  adminEmail: '',
  adminPassword: '',
};

const INITIAL_BRANCH_FORM = {
  name: '',
  city: '',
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

export default function PlatformDashboard() {
  const [orgs, setOrgs] = useState<PlatformOrganization[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);
  const [form, setForm] = useState<CreateOrganizationPayload>(INITIAL_ORG_FORM);

  const [togglingOrgId, setTogglingOrgId] = useState<string | null>(null);
  const [branchTargetOrg, setBranchTargetOrg] = useState<PlatformOrganization | null>(null);
  const [branchForm, setBranchForm] = useState(INITIAL_BRANCH_FORM);
  const [savingBranch, setSavingBranch] = useState(false);
  const [togglingBranchId, setTogglingBranchId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrganizations();
      setOrgs(data);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to load organizations.');
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orgs.filter((org) => {
      if (statusFilter === 'active' && !org.isActive) return false;
      if (statusFilter === 'suspended' && org.isActive) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        org.branches.some(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            (b.city ?? '').toLowerCase().includes(q)
        )
      );
    });
  }, [orgs, searchQuery, statusFilter]);

  const summary = useMemo(() => {
    return orgs.reduce(
      (acc, org) => {
        acc.totalOrgs += 1;
        if (org.isActive) acc.activeOrgs += 1;
        acc.totalBranches += org._count?.branches ?? org.branches.length;
        acc.totalUsers += org._count?.users ?? 0;
        acc.totalEmployees += org._count?.employees ?? 0;
        return acc;
      },
      {
        totalOrgs: 0,
        activeOrgs: 0,
        totalBranches: 0,
        totalUsers: 0,
        totalEmployees: 0,
      }
    );
  }, [orgs]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    setError(null);
    try {
      await createOrganization({
        ...form,
        name: form.name.trim(),
        slug: form.slug?.trim() || undefined,
        branchName: form.branchName?.trim() || undefined,
        city: form.city?.trim() || undefined,
        adminName: form.adminName.trim(),
        adminEmail: form.adminEmail.trim(),
      });
      toast.success('Organization and Org Admin provisioned.');
      setCreateOpen(false);
      setForm(INITIAL_ORG_FORM);
      await load();
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to provision organization.');
      setError(message);
      toast.error(message);
    } finally {
      setSavingOrg(false);
    }
  }

  async function onToggleOrg(org: PlatformOrganization) {
    const nextActive = !org.isActive;
    const actionLabel = nextActive ? 'activate' : 'suspend';
    if (
      !window.confirm(
        `Are you sure you want to ${actionLabel} "${org.name}"? ${
          nextActive
            ? 'Users in this organization will regain access.'
            : 'All users in this organization will be blocked immediately.'
        }`
      )
    ) {
      return;
    }

    setError(null);
    setTogglingOrgId(org.id);
    try {
      await setOrganizationStatus(org.id, nextActive);
      toast.success(
        `${org.name} ${nextActive ? 'activated' : 'suspended'}.`
      );
      await load();
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to update status.');
      setError(message);
      toast.error(message);
    } finally {
      setTogglingOrgId(null);
    }
  }

  async function onCreateBranch(e: FormEvent) {
    e.preventDefault();
    if (!branchTargetOrg) return;

    setSavingBranch(true);
    setError(null);
    try {
      await createOrganizationBranch(branchTargetOrg.id, {
        name: branchForm.name.trim(),
        city: branchForm.city.trim() || undefined,
        timezone: branchForm.timezone,
        adminName: branchForm.adminName.trim() || undefined,
        adminEmail: branchForm.adminEmail.trim() || undefined,
        adminPassword: branchForm.adminPassword || undefined,
      });
      toast.success(`Branch added to ${branchTargetOrg.name}.`);
      setBranchTargetOrg(null);
      setBranchForm(INITIAL_BRANCH_FORM);
      await load();
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to create branch.');
      setError(message);
      toast.error(message);
    } finally {
      setSavingBranch(false);
    }
  }

  async function onToggleBranch(orgId: string, branchId: string, nextActive: boolean) {
    setError(null);
    setTogglingBranchId(branchId);
    try {
      await setBranchStatus(orgId, branchId, nextActive);
      toast.success(`Branch ${nextActive ? 'activated' : 'suspended'}.`);
      await load();
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to update branch status.');
      setError(message);
      toast.error(message);
    } finally {
      setTogglingBranchId(null);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Super Admin</h1>
          <p className="text-sm text-slate-500">
            Provision organizations, manage branches, and enforce tenant status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
        >
          Create Organization
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Organizations</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.activeOrgs}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {summary.totalOrgs}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Branches</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.totalBranches}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Users</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.totalUsers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-slate-500">Employees</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.totalEmployees}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              ['all', 'All'],
              ['active', 'Active'],
              ['suspended', 'Suspended'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer ${
                statusFilter === value
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search org, slug, branch, city..."
          aria-label="Search organizations"
          className="w-64 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Branches</th>
              <th className="px-4 py-3">Users</th>
              <th className="px-4 py-3">Employees</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : filteredOrgs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No organizations found.
                </td>
              </tr>
            ) : (
              filteredOrgs.map((org) => (
                <tr key={org.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{org.name}</div>
                    {org.branches.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {org.branches.map((branch) => (
                          <button
                            key={branch.id}
                            type="button"
                            disabled={togglingBranchId === branch.id || !org.isActive}
                            onClick={() =>
                              void onToggleBranch(org.id, branch.id, !branch.isActive)
                            }
                            title="Click to toggle branch status"
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                              branch.isActive
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-amber-50 text-amber-700 line-through hover:bg-amber-100'
                            }`}
                          >
                            {branch.name}
                            {branch.city ? ` (${branch.city})` : ''}
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {org.slug}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {org._count?.branches ?? org.branches.length}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {org._count?.users ?? 0}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {org._count?.employees ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        org.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {org.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      disabled={!org.isActive}
                      onClick={() => {
                        setBranchTargetOrg(org);
                        setBranchForm(INITIAL_BRANCH_FORM);
                      }}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      + Branch
                    </button>
                    <button
                      type="button"
                      disabled={togglingOrgId === org.id}
                      onClick={() => void onToggleOrg(org)}
                      className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      {togglingOrgId === org.id
                        ? 'Updating...'
                        : org.isActive
                          ? 'Suspend'
                          : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={onSubmit}
            className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              New Organization &amp; Org Admin
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Organization Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Slug (optional)"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="HQ Branch Name"
                value={form.branchName}
                onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={form.timezone ?? 'Asia/Kolkata'}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Org Admin Name"
                value={form.adminName}
                onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Org Admin Email"
                value={form.adminEmail}
                onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Org Admin Password (min 6 chars)"
                value={form.adminPassword}
                onChange={(e) =>
                  setForm({ ...form, adminPassword: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingOrg}
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOrg}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                {savingOrg ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {branchTargetOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={onCreateBranch}
            className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Add Branch — {branchTargetOrg.name}
              </h2>
              <p className="text-xs text-slate-500">
                Optionally provision a BranchAdmin account for this branch.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Branch Name"
                value={branchForm.name}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, name: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="City"
                value={branchForm.city}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, city: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={branchForm.timezone}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, timezone: e.target.value })
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <input
                placeholder="Branch Admin Name (optional)"
                value={branchForm.adminName}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, adminName: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Branch Admin Email (optional)"
                value={branchForm.adminEmail}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, adminEmail: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                minLength={6}
                placeholder="Branch Admin Password (if assigning admin)"
                value={branchForm.adminPassword}
                onChange={(e) =>
                  setBranchForm({ ...branchForm, adminPassword: e.target.value })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingBranch}
                onClick={() => setBranchTargetOrg(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBranch}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                {savingBranch ? 'Saving...' : 'Create Branch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}