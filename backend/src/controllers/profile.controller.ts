import type { Request, Response } from 'express';
import { Role } from '../generated/prisma/client.ts';
import { AppError } from '../utils/AppError.ts';
import { getOrgScope } from '../utils/tenantScope.ts';
import {
  getMyProfile,
  updateMyProfile,
  updateMyPassword,
  updateMyPreferences,
} from '../services/profile.service.ts';

function resolveProfileOrgId(req: Request): string | null {
  const user = req.user!;
  if (user.role === Role.PlatformAdmin) {
    return null;
  }
  return getOrgScope(user).organizationId;
}

export async function fetchProfile(req: Request, res: Response): Promise<void> {
  const organizationId = resolveProfileOrgId(req);
  const profile = await getMyProfile(organizationId, req.user!.userId);
  res.status(200).json({ profile });
}

export async function editProfile(req: Request, res: Response): Promise<void> {
  const organizationId = resolveProfileOrgId(req);
  const profile = await updateMyProfile(organizationId, req.user!.userId, req.body);
  res.status(200).json({
    message: 'Profile updated successfully.',
    profile,
  });
}

export async function editPreferences(req: Request, res: Response): Promise<void> {
  const organizationId = resolveProfileOrgId(req);
  const preferences = await updateMyPreferences(organizationId, req.user!.userId, req.body);
  res.status(200).json({
    message: 'Display preferences updated successfully.',
    preferences,
  });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const organizationId = resolveProfileOrgId(req);
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    throw new AppError('Current password and new password are required.', 400);
  }

  if (newPassword.length < 6) {
    throw new AppError('New password must be at least 6 characters long.', 400);
  }

  await updateMyPassword(organizationId, req.user!.userId, currentPassword, newPassword);
  res.status(200).json({ message: 'Password updated successfully.' });
}