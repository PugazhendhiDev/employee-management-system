import express from 'express';
import {
  getLeaves,
  createLeaveRequest,
  changeLeaveStatus,
  deleteLeaveRequest,
} from '../controllers/leave.controller.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';

const router = express.Router();

router.get('/', verifyToken, getLeaves);
router.post('/', verifyToken, authorizeRoles('User'), createLeaveRequest);
router.patch('/:id/status', verifyToken, authorizeRoles('Admin'), changeLeaveStatus);
router.delete('/:id', verifyToken, authorizeRoles('User'), deleteLeaveRequest);

export default router;
