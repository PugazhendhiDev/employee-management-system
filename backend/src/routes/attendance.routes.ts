import express from 'express';
import {
  getAttendance,
  clockIn,
  clockOut,
  markAttendance,
} from '../controllers/attendance.controller.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';

const router = express.Router();

router.get('/', verifyToken, getAttendance);
router.get('/me', verifyToken, authorizeRoles('User'), getAttendance);
router.post('/check-in', verifyToken, authorizeRoles('User'), clockIn);
router.post('/check-out', verifyToken, authorizeRoles('User'), clockOut);
router.post('/mark', verifyToken, authorizeRoles('Admin'), markAttendance);
router.put('/manual', verifyToken, authorizeRoles('Admin'), markAttendance);

export default router;