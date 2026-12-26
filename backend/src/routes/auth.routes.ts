import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { requestOTP, verifyOTP, getVerifiedEmailForUser, getUserProfileForUser, deleteUserFromStore, saveUserToStore, generateAndSendOTP } from '../controllers/auth.controller';
import passport, { exchangeGooglePopupCode } from '../utils/passport';
import { generateToken } from '../utils/jwt';
import { prisma } from '../utils/prisma';
import { deletePrivateDocumentsFor } from '../utils/privateDocuments';
import { clearCustomerWishlist, findDealerForUser, purgeDealerAndUserData } from './dealer.routes';
import { ensureTerminatedEmailsLoaded, hasVerifiedPoolingProfileForUser, isAccountTerminated, purgePoolingUser, refreshPoolingStore, resolveUserPhone, resolveUserStudentDetails, resolveUserUniversityEmail, syncUserPhoneAcrossPooling, syncUserUniversityEmail } from './pooling.routes';

const router = Router();

function isAllowedRedirectHost(hostname: string): boolean {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'afterbrakes.in' ||
    host.endsWith('.afterbrakes.in') ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.onrender.com')
  );
}

function getFrontendUrl(req?: any): string {
  // 1. Check OAuth state parameter (exact origin user clicked login from)
  if (req?.query?.state && typeof req.query.state === 'string') {
    try {
      const u = new URL(req.query.state);
      if (isAllowedRedirectHost(u.hostname) && (u.protocol === 'https:' || u.protocol === 'http:')) {
        return `${u.protocol}//${u.host}`;
      }
    } catch {}
  }

  // 2. Check origin or referer header
  if (req) {
    const origin = req.get('origin') || req.get('referer');
    if (origin) {
      try {
        const u = new URL(origin);
        if (isAllowedRedirectHost(u.hostname) && (u.protocol === 'https:' || u.protocol === 'http:')) {
          return `${u.protocol}//${u.host}`;
        }
      } catch {}
    }
  }

  // 3. Always prefer explicit env var first
  const envUrl = process.env.FRONTEND_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/$/, '');
  }
  // 4. Fallback for production deployments without FRONTEND_URL set
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    return 'https://afterbrakes.in';
  }
  return 'http://localhost:5173';
}

router.post('/send-otp', requestOTP);
router.post('/verify-otp', verifyOTP);

router.post('/google/exchange', async (req, res) => {
  const origin = req.get('origin');
  // The CORS middleware validates the origin. The custom header prevents cross-site form posts.
  if (!origin || req.get('X-Requested-With') !== 'XmlHttpRequest') {
    return res.status(403).json({ message: 'Invalid Google sign-in request.' });
  }
  const code = req.body?.code;
  if (typeof code !== 'string' || !code || code.length > 4096) {
    return res.status(400).json({ message: 'A Google authorization code is required.' });
  }
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({ message: 'Google sign-in is unavailable.' });
  }

  try {
    const user = await exchangeGooglePopupCode(code, origin);
    await ensureTerminatedEmailsLoaded().catch(() => {});
    if (isAccountTerminated(user.email)) {
      return res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
    }
    saveUserToStore(user.id, user.email, user.name ?? undefined);
    await generateAndSendOTP(user.email, user.id, true, true);
    return res.json({ email: user.email, name: user.name });
  } catch {
    console.warn('[Google OAuth] Popup code exchange failed');
    return res.status(401).json({ message: 'Google verification failed. Please try again.' });
  }
});

// Google OAuth routes
router.get(
  '/google',
  (req, res, next) => {
    let clientOrigin = '';
    const referer = req.get('referer');
    if (referer) {
      try {
        const u = new URL(referer);
        clientOrigin = `${u.protocol}//${u.host}`;
      } catch {}
    }
    const state = clientOrigin || (req.query?.from as string) || '';

    passport.authenticate('google', {
      scope: ['profile', 'email'],
      session: false,
      prompt: 'select_account',
      state: state || undefined,
    } as any)(req, res, next);
  }
);

router.get(
  '/google/callback',
  (req, res, next) => {
    const frontendUrl = getFrontendUrl(req);
    passport.authenticate('google', {
      session: false,
      failureRedirect: `${frontendUrl}/auth?error=GoogleLoginFailed`,
    })(req, res, next);
  },
  async (req, res) => {
    const frontendUrl = getFrontendUrl(req);
    const user = req.user as any;

    if (!user) {
      console.error('[Google OAuth] No user object after authentication');
      return res.redirect(`${frontendUrl}/auth?error=UserNotFound`);
    }

    try {
      await ensureTerminatedEmailsLoaded().catch(() => {});
      if (isAccountTerminated(user.email)) {
        return res.redirect(`${frontendUrl}/auth?error=AccountTerminated`);
      }
      // Save user to store for fallback lookups
      saveUserToStore(user.id, user.email, user.name);

      // Instantly generate 6-digit OTP code and dispatch email asynchronously
      await generateAndSendOTP(user.email, user.id, true, true);

      console.log(`[Google OAuth] User authenticated: ${user.email}, OTP registered, redirecting to Confirm It's You page`);

      const nameParam = user.name ? `&name=${encodeURIComponent(user.name)}` : '';
      return res.redirect(
        `${frontendUrl}/auth?google_otp=true&email=${encodeURIComponent(user.email)}${nameParam}`
      );
    } catch (err: any) {
      console.error('[Google OAuth] Error processing callback:', err?.message || err);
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
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
    const email = decoded.email || getVerifiedEmailForUser(decoded.id);

    const cleanEmail = (email || '').trim().toLowerCase();
    await ensureTerminatedEmailsLoaded().catch(() => {});
    if (isAccountTerminated(cleanEmail)) {
      return res.status(403).json({ message: 'This account has been terminated.' });
    }

    let name: string | undefined;
    let phone: string | undefined;
    try {
      const dbUser = cleanEmail ? await prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null) : null;
      if (dbUser?.name) name = dbUser.name;
    } catch {}

    const memUser = getUserProfileForUser(decoded.id, cleanEmail);
    if (!name && memUser?.name && memUser.name !== 'User') {
      name = memUser.name;
    }
    if (memUser?.phone) {
      phone = memUser.phone;
    }
    if (!phone) {
      const resolvedPhone = await resolveUserPhone(decoded.id, cleanEmail);
      if (resolvedPhone) phone = resolvedPhone;
    }

    const dealerCheck = await findDealerForUser(decoded.id, cleanEmail);
    const isDealer = Boolean(dealerCheck.isDealer && dealerCheck.dealer);
    const isPendingReview = Boolean(dealerCheck.isPendingReview);
    const hasPoolingProfile = await hasVerifiedPoolingProfileForUser(decoded.id, cleanEmail);
    const role = isDealer ? 'DEALER' : 'CUSTOMER';
    const isAdmin = cleanEmail === 'afterbrakes@gmail.com';
    if (!phone && dealerCheck.dealer?.phone) {
      phone = dealerCheck.dealer.phone;
    }

    const studentDetails = resolveUserStudentDetails(decoded.id, cleanEmail);
    const resolvedUniversityEmail =
      studentDetails.universityEmail ||
      memUser?.universityEmail ||
      resolveUserUniversityEmail(decoded.id, cleanEmail) ||
      '';

    return res.json({
      id: decoded.id,
      email,
      name,
      phone: phone || '',
      universityEmail: resolvedUniversityEmail,
      collegeName: studentDetails.collegeName || '',
      collegeIdFrontUrl: studentDetails.collegeIdFrontUrl || '',
      collegeIdBackUrl: studentDetails.collegeIdBackUrl || '',
      role,
      isDealer,
      isPendingReview,
      hasPoolingProfile,
      isAdmin,
      applicationStatus: dealerCheck.dealer?.applicationStatus || (isDealer ? 'APPROVED' : null),
      dealer: dealerCheck.dealer || null
    });
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
});

// Update authenticated user profile (name, phone)
router.put('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
    const { name, phone, universityEmail } = req.body || {};
    const email = decoded.email || getVerifiedEmailForUser(decoded.id);
    const cleanEmail = String(email || '').trim().toLowerCase();
    await ensureTerminatedEmailsLoaded();
    if (cleanEmail && isAccountTerminated(cleanEmail)) {
      return res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
    }
    const BLOCKED_PERSONAL_EMAIL_DOMAINS = new Set([
      'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'yahoo.co.uk',
      'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.in', 'hotmail.com', 'hotmail.in',
      'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
      'protonmail.com', 'proton.me', 'pm.me', 'rediffmail.com', 'zoho.com', 'zohomail.com', 'zohomail.in',
      'gmx.com', 'yandex.com', 'mail.com', 'inbox.com', 'tutanota.com', 'tuta.com', 'fastmail.com',
    ]);
    const cleanName = typeof name === 'string' && name.trim() ? name.trim() : undefined;
    const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : undefined;
    let cleanUniversityEmail: string | undefined;
    if (typeof universityEmail === 'string' && universityEmail.trim()) {
      const normalizedUni = universityEmail.trim().toLowerCase();
      const domain = normalizedUni.split('@')[1] || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUni) || !domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain)) {
        return res.status(400).json({ message: 'Enter university mail id.' });
      }
      cleanUniversityEmail = normalizedUni;
    }

    if (!cleanName && !cleanPhone && !cleanUniversityEmail) {
      return res.status(400).json({ message: 'Name, phone, or university email is required' });
    }

    const existingMem = getUserProfileForUser(decoded.id, cleanEmail || email);
    saveUserToStore(decoded.id, cleanEmail || email, cleanName || existingMem?.name, cleanPhone, cleanUniversityEmail);

    try {
      if (cleanName && cleanEmail) {
        await prisma.user.update({
          where: { email: cleanEmail },
          data: { name: cleanName },
        }).catch(() => null);
      }
    } catch {}

    if (cleanPhone || cleanUniversityEmail) {
      await refreshPoolingStore();
    }
    if (cleanPhone) {
      await syncUserPhoneAcrossPooling(decoded.id, cleanEmail, cleanPhone);
    }
    if (cleanUniversityEmail) {
      syncUserUniversityEmail(decoded.id, cleanEmail, cleanUniversityEmail);
    }

    return res.json({
      success: true,
      name: cleanName || existingMem?.name,
      phone: cleanPhone || existingMem?.phone || '',
      universityEmail: cleanUniversityEmail || existingMem?.universityEmail || resolveUserUniversityEmail(decoded.id, cleanEmail) || '',
      email: cleanEmail || email,
    });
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
  let decoded: any;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET!);
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
  try {
    const userId = decoded.id;
    const email = decoded.email || getVerifiedEmailForUser(decoded.id) || getUserProfileForUser(decoded.id)?.email;
    const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;

    if (cleanEmail) {
      await prisma.user.deleteMany({ where: { email: cleanEmail } }).catch(() => null);
      await clearCustomerWishlist(cleanEmail);
      await deletePrivateDocumentsFor(cleanEmail);
    }
    await purgeDealerAndUserData(userId, cleanEmail, true);
    await purgePoolingUser(userId, cleanEmail);
    deleteUserFromStore(userId, cleanEmail);

    return res.json({ success: true, message: 'Account deleted successfully' });
  } catch {
    return res.status(500).json({ message: 'Failed to delete account' });
  }
});

export default router;
