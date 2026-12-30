import express from 'express';
import {
  getAttendance,
  clockIn,
  clockOut,
  markAttendance,
} from '../controllers/attendance.controller.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';

const router = express.Router();

router.get('/', getAttendance);
router.get('/me', authorizeRoles('User'), getAttendance);
router.post('/check-in', authorizeRoles('User'), clockIn);
router.post('/check-out', authorizeRoles('User'), clockOut);
router.post('/mark', authorizeRoles('Admin'), markAttendance);
router.put('/manual', authorizeRoles('Admin'), markAttendance);

export default router;