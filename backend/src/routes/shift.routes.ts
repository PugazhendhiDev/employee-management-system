import { Router } from 'express';
import { prisma } from '../lib/prisma.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';

const router = Router();

router.get('/', verifyToken, async (_req, res, next) => {
  try {
    const shifts = await prisma.shift.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        timeZone: true,
        startMinutes: true,
        graceMinutes: true,
        endMinutes: true,
        halfDayHours: true,
      },
    });

    res.status(200).json({ shifts });
  } catch (err) {
    next(err);
  }
});

export default router;