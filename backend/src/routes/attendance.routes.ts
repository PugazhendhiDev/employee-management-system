import express from 'express';
import {
  getAttendance,
  clockIn,
  clockOut,
  markAttendance,
} from '../controllers/attendance.controller.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';
import { Role } from '../generated/prisma/client.ts';

const router = express.Router();

router.get('/', getAttendance);
router.get('/me', authorizeRoles(Role.User, Role.BranchAdmin), getAttendance);
router.post('/check-in', authorizeRoles(Role.User, Role.BranchAdmin), clockIn);
router.post('/check-out', authorizeRoles(Role.User, Role.BranchAdmin), clockOut);
router.post('/mark', authorizeRoles(Role.OrgAdmin, Role.BranchAdmin), markAttendance);
router.put('/manual', authorizeRoles(Role.OrgAdmin, Role.BranchAdmin), markAttendance);

export default router;