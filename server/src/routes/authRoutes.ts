import { Router } from 'express';
import {
  forgotPassword,
  getCurrentWorkspace,
  login,
  logout,
  register,
  resendOtp,
  resetPassword,
  verifyEmail,
} from '../controllers/authController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { tenantMiddleware } from '../middleware/tenantMiddleware.js';

const router = Router();

router.post('/register', register);
router.post('/verify-email', verifyEmail);
router.post('/resend-otp', resendOtp);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/logout', logout);
router.get('/me', authMiddleware, tenantMiddleware, getCurrentWorkspace);

export default router;
