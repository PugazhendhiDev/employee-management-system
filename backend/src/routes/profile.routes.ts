import express from 'express';
import {
  fetchProfile,
  editProfile,
  changePassword,
} from '../controllers/profile.controller.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';

const router = express.Router();

router.get('/', verifyToken, fetchProfile);
router.put('/', verifyToken, editProfile);
router.patch('/password', verifyToken, changePassword);

export default router;
