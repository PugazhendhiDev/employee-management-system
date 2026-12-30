import { Request, Response } from 'express';
import { signinUser, logoutUser } from '../services/auth.service.ts';

const isProd = process.env.NODE_ENV === 'production';

const cookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export async function signin(req: Request, res: Response): Promise<void> {
  const { user, token } = await signinUser(req.body);

  res.cookie('token', token, cookieOptions);
  res.status(200).json({ user, token });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await logoutUser(req.user?.userId);

  res.clearCookie('token', {
    httpOnly: cookieOptions.httpOnly,
    secure: cookieOptions.secure,
    sameSite: cookieOptions.sameSite,
    path: cookieOptions.path,
  });
  res.status(200).json({ message: 'Logged out successfully.' });
}

export async function verify(req: Request, res: Response): Promise<void> {
  res.status(200).json({
    authenticated: true,
    user: req.user,
  });
}