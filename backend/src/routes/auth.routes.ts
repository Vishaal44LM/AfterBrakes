import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { requestOTP, verifyOTP, generateAndSendOTP, getVerifiedEmailForUser, deleteUserFromStore } from '../controllers/auth.controller';
import passport from '../utils/passport';

const router = Router();
function getFrontendUrl(): string {
  const envUrl = process.env.FRONTEND_URL;
  if (envUrl && !envUrl.includes('localhost')) {
    return envUrl;
  }
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    return 'https://afterbrakes.in';
  }
  return envUrl || 'http://localhost:5173';
}

router.post('/send-otp', requestOTP);
router.post('/verify-otp', verifyOTP);

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'], session: false, prompt: 'select_account' })
);

router.get(
  '/google/callback',
  (req, res, next) => {
    const frontendUrl = getFrontendUrl();
    passport.authenticate('google', { 
      session: false, 
      failureRedirect: `${frontendUrl}/auth?error=GoogleLoginFailed` 
    })(req, res, next);
  },
  async (req, res) => {
    const frontendUrl = getFrontendUrl();
    const user = req.user as any;
    if (!user) {
      return res.redirect(`${frontendUrl}/auth?error=UserNotFound`);
    }
    
    try {
      await generateAndSendOTP(user.email, user.id, true);
    } catch (err: any) {
      console.error('[Google OAuth] Error sending OTP email:', err?.message || err);
    }
    res.redirect(`${frontendUrl}/auth?google_otp=true&email=${encodeURIComponent(user.email)}`);
  }
);

// Authenticated user profile endpoint
router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    const email = decoded.email || getVerifiedEmailForUser(decoded.id);
    return res.json({ id: decoded.id, email });
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
});

// Delete user account endpoint
router.delete('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    const userId = decoded.id;
    const email = decoded.email;

    deleteUserFromStore(userId, email);

    return res.json({ success: true, message: 'User account deleted successfully' });
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
});

export default router;
