import express from 'express';
import { getDashboard } from '../controllers/dashboard.controller.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';

const router = express.Router();

router.get('/', verifyToken, getDashboard);

export default router;
