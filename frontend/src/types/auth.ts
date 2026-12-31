export type Role = "PlatformAdmin" | "OrgAdmin" | "BranchAdmin" | "User";

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string | null;
  branchId: string | null;
  isActive?: boolean;
}