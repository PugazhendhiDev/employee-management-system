import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import {
  getMyProfile,
  updateMyProfile,
  updateMyPassword,
  updateMyPreferences,
} from '../services/profile.service.ts';

export async function fetchProfile(req: Request, res: Response): Promise<void> {
  const profile = await getMyProfile(req.user!.userId);
  res.status(200).json({ profile });
}

export async function editProfile(req: Request, res: Response): Promise<void> {
  const profile = await updateMyProfile(req.user!.userId, req.body);
  res.status(200).json({
    message: 'Profile updated successfully.',
    profile,
  });
}

export async function editPreferences(req: Request, res: Response): Promise<void> {
  const preferences = await updateMyPreferences(req.user!.userId, req.body);
  res.status(200).json({
    message: 'Display preferences updated successfully.',
    preferences,
  });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    throw new AppError('Current password and new password are required.', 400);
  }

  if (newPassword.length < 6) {
    throw new AppError('New password must be at least 6 characters long.', 400);
  }

  await updateMyPassword(req.user!.userId, currentPassword, newPassword);
  res.status(200).json({ message: 'Password updated successfully.' });
}