import express from 'express';
import {
  fetchProfile,
  editProfile,
  changePassword,
  editPreferences,
} from '../controllers/profile.controller.ts';

const router = express.Router();

router.get('/', fetchProfile);
router.put('/', editProfile);
router.patch('/password', changePassword);
router.patch('/preferences', editPreferences);

export default router;