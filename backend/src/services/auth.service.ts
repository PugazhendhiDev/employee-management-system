import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface Signin {
  email: string;
  password: string;
}

interface TokenPayload {
  userId: string;
  name: string;
  email: string;
  role: string;
  organizationId: string | null;
  branchId: string | null;
}

function generateToken(payload: TokenPayload): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured.', 500);
  }

  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export async function signinUser(data: Signin) {
  const normalizedEmail = data.email?.trim().toLowerCase();
  const { password } = data;

  if (!normalizedEmail || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      employee: {
        select: { status: true },
      },
      organization: {
        select: { isActive: true },
      },
      branch: {
        select: { isActive: true },
      },
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isActive || user.employee?.status === 'Inactive') {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  if (user.role !== 'PlatformAdmin' && user.organization && !user.organization.isActive) {
    throw new AppError('Organization is suspended. Contact platform support.', 403);
  }

  if (
    user.role !== 'PlatformAdmin' &&
    user.role !== 'OrgAdmin' &&
    user.branch &&
    !user.branch.isActive
  ) {
    throw new AppError('Branch is suspended. Contact your administrator.', 403);
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  const organizationId = updatedUser.organizationId ?? null;
  const branchId = updatedUser.branchId ?? null;

  const token = generateToken({
    userId: updatedUser.id,
    name: updatedUser.name,
    email: updatedUser.email,
    role: updatedUser.role,
    organizationId,
    branchId,
  });

  return {
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      organizationId,
      branchId,
      isActive: updatedUser.isActive,
      lastLogin: updatedUser.lastLogin,
    },
    token,
  };
}

export async function logoutUser(userId?: string) {
  if (!userId) return;

  await prisma.user.update({
    where: { id: userId },
    data: { lastLogout: new Date() },
  });
}