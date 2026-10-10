import { Router } from 'express';
import { requestOTP, verifyOTP, generateAndSendOTP } from '../controllers/auth.controller';
import passport from '../utils/passport';

const router = Router();
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

router.post('/send-otp', requestOTP);
router.post('/verify-otp', verifyOTP);

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'], session: false, prompt: 'select_account' })
);

router.get(
  '/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${FRONTEND_URL}/auth?error=GoogleLoginFailed` }),
  async (req, res) => {
    const user = req.user as any;
    if (!user) {
      return res.redirect(`${FRONTEND_URL}/auth?error=UserNotFound`);
    }
    
    try {
      generateAndSendOTP(user.email, user.id, true).catch(console.error);
      res.redirect(`${FRONTEND_URL}/auth?google_otp=true&email=${encodeURIComponent(user.email)}`);
    } catch (err) {
      res.redirect(`${FRONTEND_URL}/auth?error=FailedToSendGoogleOTP`);
    }
  }
);

export default router;
