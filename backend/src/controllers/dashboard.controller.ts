import { Request, Response } from 'express';
import {
  getAdminDashboardStats,
  getUserDashboardStats,
} from '../services/dashboard.service.ts';

export async function getDashboard(req: Request, res: Response): Promise<void> {
  if (req.user?.role === 'Admin') {
    const data = await getAdminDashboardStats();
    res.status(200).json(data);
    return;
  }

  const data = await getUserDashboardStats(req.user!.userId);
  res.status(200).json(data);
}
