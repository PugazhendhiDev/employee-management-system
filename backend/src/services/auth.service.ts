import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface Signup {
  email: string;
  name: string;
  password: string;
  role: 'Admin' | 'User';
}

const ALLOWED_ROLES = ['Admin', 'User'] as const;

interface Signin {
  email: string;
  password: string;
}

function generateToken(userId: string, name: string, email: string, role: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured.', 500);
  }

  return jwt.sign({ userId, name, email, role }, secret, { expiresIn: '7d' });
}

export async function signupUser(data: Signup) {
  const { email, name, password, role } = data;

  if (!email || !name || !password || !role) {
    throw new AppError('Email, name, password, and role are required.', 400);
  }

  if (!ALLOWED_ROLES.includes(role)) {
    throw new AppError("Role must be either 'Admin' or 'User'.", 400);
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw new AppError('Email is already registered.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role,
      lastLogin: new Date(),
    },
  });

  const token = generateToken(user.id, user.name, user.email, user.role);

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      lastLogin: user.lastLogin,
    },
    token,
  };
}

export async function signinUser(data: Signin) {
  const { email, password } = data;

  if (!email || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  const token = generateToken(updatedUser.id, updatedUser.name, updatedUser.email, updatedUser.role);

  return {
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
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
