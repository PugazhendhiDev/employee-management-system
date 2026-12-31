import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface UpdateProfileInput {
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export type DisplayTimezoneMode = 'auto' | 'manual';

export interface UpdatePreferencesInput {
  displayTimezoneMode?: DisplayTimezoneMode;
  displayTimezone: string;
}

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function getMyProfile(
  organizationId: string | null | undefined,
  userId: string
) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...(organizationId ? { organizationId } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      organizationId: true,
      branchId: true,
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
          city: true,
          timezone: true,
        },
      },
      lastLogin: true,
      createdAt: true,
      employee: {
        include: {
          department: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, timezone: true } },
          shift: {
            select: {
              id: true,
              name: true,
              timeZone: true,
              startMinutes: true,
              endMinutes: true,
              graceMinutes: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  return user;
}

export async function updateMyProfile(
  organizationId: string | null | undefined,
  userId: string,
  data: UpdateProfileInput
) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...(organizationId ? { organizationId } : {}),
    },
    include: { employee: true },
  });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  await prisma.$transaction(async (tx) => {
    if (user.employee) {
      const firstName = data.firstName?.trim() || user.employee.firstName;
      const lastName = data.lastName?.trim() || user.employee.lastName;

      await tx.employee.update({
        where: { id: user.employee.id },
        data: {
          firstName,
          lastName,
          phone:
            data.phone !== undefined
              ? data.phone.trim() || null
              : user.employee.phone,
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { name: `${firstName} ${lastName}` },
      });
    } else if (data.name?.trim()) {
      await tx.user.update({
        where: { id: user.id },
        data: { name: data.name.trim() },
      });
    }
  });

  return getMyProfile(organizationId, userId);
}

export async function updateMyPreferences(
  organizationId: string | null | undefined,
  userId: string,
  data: UpdatePreferencesInput
) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...(organizationId ? { organizationId } : {}),
    },
    select: { id: true },
  });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const mode: DisplayTimezoneMode =
    data.displayTimezoneMode === 'manual' ? 'manual' : 'auto';
  const displayTimezone = data.displayTimezone?.trim();

  if (!displayTimezone || !isValidTimeZone(displayTimezone)) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  return {
    displayTimezoneMode: mode,
    displayTimezone,
  };
}

export async function updateMyPassword(
  organizationId: string | null | undefined,
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...(organizationId ? { organizationId } : {}),
    },
  });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });
}