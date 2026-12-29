import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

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
