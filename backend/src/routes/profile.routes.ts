import express from 'express';
import {
  fetchProfile,
  editProfile,
  changePassword,
  editPreferences,
} from '../controllers/profile.controller.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';

const router = express.Router();

router.get('/', verifyToken, fetchProfile);
router.put('/', verifyToken, editProfile);
router.patch('/password', verifyToken, changePassword);
router.patch('/preferences', verifyToken, editPreferences);

export default router;