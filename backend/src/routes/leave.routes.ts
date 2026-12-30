import express from 'express';
import {
  getLeaves,
  createLeaveRequest,
  changeLeaveStatus,
  deleteLeaveRequest,
} from '../controllers/leave.controller.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';

const router = express.Router();

router.get('/', getLeaves);
router.post('/', authorizeRoles('User'), createLeaveRequest);
router.patch('/:id/status', authorizeRoles('Admin'), changeLeaveStatus);
router.delete('/:id', authorizeRoles('User'), deleteLeaveRequest);

export default router;
