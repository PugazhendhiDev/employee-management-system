import { Request, Response } from 'express';
import { signupUser, signinUser, logoutUser } from '../services/auth.service.ts';
import { AppError } from '../utils/AppError.ts';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export async function signup(req: Request, res: Response): Promise<void> {
  const { user, token } = await signupUser(req.body);

  res.cookie('token', token, cookieOptions);
  res.status(201).json({ user, token });
}

export async function signin(req: Request, res: Response): Promise<void> {
  const { user, token } = await signinUser(req.body);

  res.cookie('token', token, cookieOptions);
  res.status(200).json({ user, token });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized.', 401);
  }

  await logoutUser(req.user.userId);

  res.clearCookie('token');
  res.status(200).json({ message: 'Logged out successfully.' });
}
