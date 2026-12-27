import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface UpdateProfileInput {
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export async function getMyProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      lastLogin: true,
      createdAt: true,
      employee: {
        include: {
          department: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  return user;
}

export async function updateMyProfile(userId: string, data: UpdateProfileInput) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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
          phone: data.phone !== undefined ? data.phone.trim() || null : user.employee.phone,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { name: `${firstName} ${lastName}` },
      });
    } else if (data.name?.trim()) {
      await tx.user.update({
        where: { id: userId },
        data: { name: data.name.trim() },
      });
    }
  });

  return getMyProfile(userId);
}

export async function updateMyPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });
}
