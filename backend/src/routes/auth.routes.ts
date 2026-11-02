import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { requestOTP, verifyOTP, getVerifiedEmailForUser, deleteUserFromStore, saveUserToStore } from '../controllers/auth.controller';
import passport from '../utils/passport';
import { generateToken } from '../utils/jwt';

const router = Router();

function getFrontendUrl(): string {
  // Always prefer explicit env var first
  const envUrl = process.env.FRONTEND_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/$/, '');
  }
  // Fallback for Render deployments without FRONTEND_URL set
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    return 'https://after-brakes.onrender.com';
  }
  return 'http://localhost:5173';
}

router.post('/send-otp', requestOTP);
router.post('/verify-otp', verifyOTP);

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
    prompt: 'select_account',
  } as any)
);

router.get(
  '/google/callback',
  (req, res, next) => {
    const frontendUrl = getFrontendUrl();
    passport.authenticate('google', {
      session: false,
      failureRedirect: `${frontendUrl}/auth?error=GoogleLoginFailed`,
    })(req, res, next);
  },
  async (req, res) => {
    const frontendUrl = getFrontendUrl();
    const user = req.user as any;

    if (!user) {
      console.error('[Google OAuth] No user object after authentication');
      return res.redirect(`${frontendUrl}/auth?error=UserNotFound`);
    }

    try {
      // Save user to in-memory store for fallback lookups
      saveUserToStore(user.id, user.email, user.name);

      // Issue JWT token directly — no OTP step needed after Google auth
      const token = generateToken(user.id, user.email);

      console.log(`[Google OAuth] User authenticated: ${user.email}, redirecting to frontend`);

      // Redirect to frontend with token in URL — frontend reads it and stores in localStorage
      return res.redirect(
        `${frontendUrl}/auth?token=${encodeURIComponent(token)}&email=${encodeURIComponent(user.email)}`
      );
    } catch (err: any) {
      console.error('[Google OAuth] Error generating token:', err?.message || err);
      return res.redirect(`${frontendUrl}/auth?error=TokenGenerationFailed`);
    }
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
