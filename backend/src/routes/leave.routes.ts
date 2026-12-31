import express from 'express';
import {
  getLeaves,
  createLeaveRequest,
  changeLeaveStatus,
  deleteLeaveRequest,
} from '../controllers/leave.controller.ts';
import { authorizeRoles } from '../middlewares/role.middleware.ts';
import { Role } from '../generated/prisma/client.ts';

const router = express.Router();

router.get('/', getLeaves);
router.post('/', authorizeRoles(Role.User, Role.BranchAdmin), createLeaveRequest);
router.patch(
  '/:id/status',
  authorizeRoles(Role.OrgAdmin, Role.BranchAdmin),
  changeLeaveStatus
);
router.delete('/:id', authorizeRoles(Role.User, Role.BranchAdmin), deleteLeaveRequest);

export default router;