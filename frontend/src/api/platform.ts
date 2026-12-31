import api from './axios';

export interface PlatformBranch {
  id: string;
  name: string;
  city: string | null;
  timezone?: string;
  isActive: boolean;
}

export interface PlatformOrganization {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: string;
  _count: {
    branches: number;
    users: number;
    employees: number;
  };
  branches: PlatformBranch[];
}

export interface CreateOrganizationPayload {
  name: string;
  slug?: string;
  branchName?: string;
  city?: string;
  timezone?: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

export interface CreateBranchPayload {
  name: string;
  city?: string;
  timezone?: string;
  adminName?: string;
  adminEmail?: string;
  adminPassword?: string;
}

export interface OrganizationResponse {
  organization: PlatformOrganization;
  message?: string;
}

export async function fetchOrganizations(): Promise<PlatformOrganization[]> {
  const { data } = await api.get<{ organizations: PlatformOrganization[] }>(
    '/platform/organizations'
  );
  return data.organizations ?? [];
}

export async function fetchOrganizationById(
  id: string
): Promise<PlatformOrganization> {
  const { data } = await api.get<OrganizationResponse>(
    `/platform/organizations/${id}`
  );
  return data.organization;
}

export async function createOrganization(
  payload: CreateOrganizationPayload
): Promise<OrganizationResponse> {
  const { data } = await api.post<OrganizationResponse>(
    '/platform/organizations',
    payload
  );
  return data;
}

export async function setOrganizationStatus(
  id: string,
  isActive: boolean
): Promise<PlatformOrganization> {
  const { data } = await api.patch<OrganizationResponse>(
    `/platform/organizations/${id}/status`,
    { isActive }
  );
  return data.organization;
}

export async function createOrganizationBranch(
  organizationId: string,
  payload: CreateBranchPayload
): Promise<{ branch: PlatformBranch; message?: string }> {
  const { data } = await api.post<{ branch: PlatformBranch; message?: string }>(
    `/platform/organizations/${organizationId}/branches`,
    payload
  );
  return data;
}

export async function setBranchStatus(
  organizationId: string,
  branchId: string,
  isActive: boolean
): Promise<PlatformBranch> {
  const { data } = await api.patch<{ branch: PlatformBranch }>(
    `/platform/organizations/${organizationId}/branches/${branchId}/status`,
    { isActive }
  );
  return data.branch;
}