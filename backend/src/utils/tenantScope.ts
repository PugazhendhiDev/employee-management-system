import { Role } from '../generated/prisma/client.ts';
import { AppError } from './AppError.ts';

export interface ScopedActor {
  userId: string;
  role: Role;
  organizationId: string | null;
  branchId: string | null;
}

export function getOrgScope(user: ScopedActor): { organizationId: string } {
  if (user.role === Role.PlatformAdmin) {
    throw new AppError('Use platform routes for cross-tenant operations.', 403);
  }
  if (!user.organizationId) {
    throw new AppError('Organization scope is missing.', 403);
  }
  return { organizationId: user.organizationId };
}

export function getBranchScope(
  user: ScopedActor,
  requestedBranchId?: string
): { organizationId: string; branchId?: string } {
  const { organizationId } = getOrgScope(user);

  if (user.role === Role.BranchAdmin) {
    if (!user.branchId) {
      throw new AppError('Branch scope is missing.', 403);
    }
    return { organizationId, branchId: user.branchId };
  }

  return requestedBranchId ? { organizationId, branchId: requestedBranchId } : { organizationId };
}