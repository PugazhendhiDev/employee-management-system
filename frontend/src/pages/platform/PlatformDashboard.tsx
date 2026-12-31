import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import {
  fetchOrganizations,
  createOrganization,
  setOrganizationStatus,
  type PlatformOrganization,
  type CreateOrganizationPayload,
} from '../../api/platform';
import api from '../../api/axios';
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

const MAX_INLINE_BRANCHES = 2;

function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function PlatformDashboard() {
  const [orgs, setOrgs] = useState<PlatformOrganization[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedOrgIds, setExpandedOrgIds] = useState<Record<string, boolean>>({});

  const [createOpen, setCreateOpen] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);
  const [form, setForm] = useState<CreateOrganizationPayload>(INITIAL_ORG_FORM);

  const [togglingOrgId, setTogglingOrgId] = useState<string | null>(null);

  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [isEditingOrg, setIsEditingOrg] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', slug: '' });

  const selectedOrg = useMemo(
    () => orgs.find((o) => o.id === selectedOrgId) ?? null,
    [orgs, selectedOrgId]
  );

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

  const metrics = useMemo(() => {
    const totalOrgs = orgs.length;
    const activeOrgs = orgs.filter((o) => o.isActive).length;
    const suspendedOrgs = totalOrgs - activeOrgs;

    const totalBranches = orgs.reduce(
      (sum, o) => sum + (o._count?.branches ?? o.branches.length),
      0
    );
    const activeBranches = orgs.reduce(
      (sum, o) => sum + o.branches.filter((b) => b.isActive).length,
      0
    );
    const suspendedBranches = Math.max(totalBranches - activeBranches, 0);

    const totalUsers = orgs.reduce((sum, o) => sum + (o._count?.users ?? 0), 0);
    const totalEmployees = orgs.reduce(
      (sum, o) => sum + (o._count?.employees ?? 0),
      0
    );

    return {
      totalOrgs,
      activeOrgs,
      suspendedOrgs,
      totalBranches,
      activeBranches,
      suspendedBranches,
      totalUsers,
      totalEmployees,
    };
  }, [orgs]);

  function toggleExpand(orgId: string) {
    setExpandedOrgIds((prev) => ({ ...prev, [orgId]: !prev[orgId] }));
  }

  function openOrgDetails(org: PlatformOrganization) {
    setSelectedOrgId(org.id);
    setEditForm({ name: org.name, slug: org.slug });
    setIsEditingOrg(false);
  }

  function closeOrgDetails() {
    if (savingEdit) return;
    setSelectedOrgId(null);
    setIsEditingOrg(false);
  }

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

  async function onSaveOrgEdit(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrg) return;

    const trimmedName = editForm.name.trim();
    const trimmedSlug = editForm.slug.trim();
    if (!trimmedName) {
      toast.error('Organization name is required.');
      return;
    }

    setSavingEdit(true);
    try {
      await api.patch(`/platform/organizations/${selectedOrg.id}`, {
        name: trimmedName,
        ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      });
      toast.success('Organization updated.');
      setIsEditingOrg(false);
      await load();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update organization.'));
    } finally {
      setSavingEdit(false);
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
      toast.success(`${org.name} ${nextActive ? 'activated' : 'suspended'}.`);
      await load();
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Failed to update status.');
      setError(message);
      toast.error(message);
    } finally {
      setTogglingOrgId(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6 p-6">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-slate-900">Super Admin</h1>
          <p className="text-sm text-slate-500">
            Provision organizations and enforce tenant status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
        >
          Create Organization
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'suspended' ? 'all' : 'suspended'))
          }
          className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 cursor-pointer"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active Organizations
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {metrics.activeOrgs}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {metrics.totalOrgs}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.suspendedOrgs === 0
              ? '0 suspended'
              : `${metrics.suspendedOrgs} suspended (click to view)`}
          </p>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active Branches
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {metrics.activeBranches}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {metrics.totalBranches}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.suspendedBranches === 0
              ? '0 suspended'
              : `${metrics.suspendedBranches} suspended`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Users
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {metrics.totalUsers}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Login accounts across all orgs
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Employees
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {metrics.totalEmployees}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Employee records across all orgs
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
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer ${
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
              <th className="px-4 py-3 whitespace-nowrap">Organization</th>
              <th className="px-4 py-3 whitespace-nowrap">Slug</th>
              <th className="px-4 py-3 whitespace-nowrap">Branches</th>
              <th className="px-4 py-3 whitespace-nowrap">Users</th>
              <th className="px-4 py-3 whitespace-nowrap">Employees</th>
              <th className="px-4 py-3 whitespace-nowrap">Status</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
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
              filteredOrgs.map((org) => {
                const isExpanded = Boolean(expandedOrgIds[org.id]);
                const hasOverflow = org.branches.length > MAX_INLINE_BRANCHES;
                const visibleBranches = isExpanded
                  ? org.branches
                  : org.branches.slice(0, MAX_INLINE_BRANCHES);
                const hiddenCount = org.branches.length - MAX_INLINE_BRANCHES;

                return (
                  <tr key={org.id} className="align-middle hover:bg-slate-50/70">
                    <td className="px-4 py-3 max-w-[320px]">
                      <button
                        type="button"
                        onClick={() => openOrgDetails(org)}
                        title={`Open ${org.name} details`}
                        className="block max-w-full truncate font-medium text-slate-900 hover:text-blue-600 hover:underline cursor-pointer text-left"
                      >
                        {org.name}
                      </button>

                      {org.branches.length > 0 && (
                        <div
                          className={`mt-1.5 flex items-center gap-1.5 ${
                            isExpanded ? 'flex-wrap' : 'overflow-hidden whitespace-nowrap'
                          }`}
                        >
                          {visibleBranches.map((branch) => (
                            <span
                              key={branch.id}
                              title={`${branch.name}${branch.city ? ` (${branch.city})` : ''}`}
                              className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs whitespace-nowrap ${
                                branch.isActive
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-amber-50 text-amber-700 line-through'
                              }`}
                            >
                              {branch.name}
                            </span>
                          ))}
                          {hasOverflow && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(org.id)}
                              className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-200 cursor-pointer"
                            >
                              {isExpanded ? 'Less' : `+${hiddenCount}`}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      <span
                        className="inline-block max-w-[140px] truncate align-bottom"
                        title={org.slug}
                      >
                        {org.slug}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                      {org._count?.branches ?? org.branches.length}
                    </td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                      {org._count?.users ?? 0}
                    </td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                      {org._count?.employees ?? 0}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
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
                        onClick={() => openOrgDetails(org)}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Details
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
                );
              })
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

      {selectedOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Organization details"
        >
          <div className="w-full max-w-xl space-y-5 rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-slate-900">
                  {selectedOrg.name}
                </h2>
                <p className="font-mono text-xs text-slate-500">{selectedOrg.slug}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!isEditingOrg && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({ name: selectedOrg.name, slug: selectedOrg.slug });
                      setIsEditingOrg(true);
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeOrgDetails}
                  className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {isEditingOrg ? (
              <form onSubmit={onSaveOrgEdit} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Organization Name *
                    </label>
                    <input
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Slug
                    </label>
                    <input
                      value={editForm.slug}
                      onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => setIsEditingOrg(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-slate-500">Status</dt>
                    <dd className="mt-1">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          selectedOrg.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {selectedOrg.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Branches</dt>
                    <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                      {selectedOrg._count?.branches ?? selectedOrg.branches.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Users</dt>
                    <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                      {selectedOrg._count?.users ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Employees</dt>
                    <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                      {selectedOrg._count?.employees ?? 0}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">Created</dt>
                    <dd className="mt-1 text-slate-800 tabular-nums">
                      {formatDate((selectedOrg as { createdAt?: string }).createdAt)}
                    </dd>
                  </div>
                </dl>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Branches (Read-only)
                    </h3>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {selectedOrg.branches.length} total
                    </span>
                  </div>
                  {selectedOrg.branches.length === 0 ? (
                    <p className="text-xs text-slate-500">No branches recorded.</p>
                  ) : (
                    <div className="max-h-36 overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 divide-y divide-slate-100 text-sm">
                      {selectedOrg.branches.map((branch) => (
                        <div
                          key={branch.id}
                          className="flex items-center justify-between px-3 py-2"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900">
                              {branch.name}
                            </span>
                            {branch.city && (
                              <span className="ml-2 text-xs text-slate-500">
                                ({branch.city})
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              branch.isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {branch.isActive ? 'Active' : 'Suspended'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={togglingOrgId === selectedOrg.id}
                    onClick={() => void onToggleOrg(selectedOrg)}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    {selectedOrg.isActive ? 'Suspend Organization' : 'Activate Organization'}
                  </button>
                  <button
                    type="button"
                    onClick={closeOrgDetails}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}