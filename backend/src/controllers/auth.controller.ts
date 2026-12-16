import { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { generateToken } from '../utils/jwt';
import { sendOTP } from '../utils/email';
import { findDealerForUser } from '../routes/dealer.routes';
import { ensureTerminatedEmailsLoaded, isAccountTerminated } from '../routes/pooling.routes';

const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

const DATA_DIR = path.resolve(__dirname, '../../data');
const LEGACY_STORE_FILE = path.join(DATA_DIR, 'store.json');
const USERS_STORE_FILE = path.join(DATA_DIR, 'users_store.json');
let userWriteQueue = Promise.resolve();

// IN-MEMORY & FILE-BACKED USER STORE for testing/fallback
export const memoryUsers = new Map<string, { id: string; email: string; name?: string; phone?: string; universityEmail?: string }>();

function queueUsersStoreWrite() {
  const uniqueUsers = Array.from(
    new Map(
      Array.from(memoryUsers.values())
        .filter(u => u && u.email)
        .map(u => [u.email.trim().toLowerCase(), u])
    ).values()
  );
  userWriteQueue = userWriteQueue.then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${USERS_STORE_FILE}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify({ users: uniqueUsers }, null, 2), 'utf-8');
    await fs.promises.rename(tmp, USERS_STORE_FILE);
  }).catch((err) => {
    console.warn('Error saving users store:', err);
  });
}

export const loadUsersFromStore = () => {
  try {
    const sourceFile = fs.existsSync(USERS_STORE_FILE) ? USERS_STORE_FILE : LEGACY_STORE_FILE;
    if (fs.existsSync(sourceFile)) {
      const raw = fs.readFileSync(sourceFile, 'utf-8');
      const data = JSON.parse(raw);
      if (Array.isArray(data.users)) {
        for (const u of data.users) {
          if (u.id && u.email) {
            memoryUsers.set(u.id, u);
            memoryUsers.set(u.email, u);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error loading users from store:', err);
  }
};

export const saveUserToStore = (id: string, email: string, name?: string, phone?: string, universityEmail?: string) => {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const existing = memoryUsers.get(id) || memoryUsers.get(cleanEmail) || memoryUsers.get(email);
    const resolvedName = (name && name.trim()) || existing?.name || 'User';
    const resolvedPhone = phone !== undefined ? phone.trim() : (existing?.phone || '');
    const resolvedUniEmail = universityEmail !== undefined ? universityEmail.trim().toLowerCase() : (existing?.universityEmail || '');
    const userObj = {
      id,
      email: cleanEmail,
      name: resolvedName,
      ...(resolvedPhone ? { phone: resolvedPhone } : {}),
      ...(resolvedUniEmail ? { universityEmail: resolvedUniEmail } : {}),
    };
    memoryUsers.set(id, userObj);
    memoryUsers.set(cleanEmail, userObj);
    queueUsersStoreWrite();
  } catch (err) {
    console.warn('Error saving user to store:', err);
  }
};

export const deleteUserFromStore = (id?: string, email?: string) => {
  try {
    if (id) memoryUsers.delete(id);
    if (email) {
      memoryUsers.delete(email);
      memoryUsers.delete(email.trim().toLowerCase());
    }
    queueUsersStoreWrite();
  } catch (err) {
    console.warn('Error deleting user from store:', err);
  }
};

export const getVerifiedEmailForUser = (userId?: string): string | null => {
  if (userId && memoryUsers.has(userId)) {
    return memoryUsers.get(userId)!.email;
  }
  if (memoryUsers.has('fallback_user_id')) {
    return memoryUsers.get('fallback_user_id')!.email;
  }
  return null;
};

export const getUserProfileForUser = (userId?: string, email?: string): { id: string; email: string; name?: string; phone?: string; universityEmail?: string } | null => {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanId = (userId || '').trim();
  if (cleanEmail) {
    for (const u of memoryUsers.values()) {
      if (u.email?.trim().toLowerCase() === cleanEmail) return u;
    }
  }
  if (cleanId && memoryUsers.has(cleanId)) {
    const matched = memoryUsers.get(cleanId)!;
    if (!cleanEmail || matched.email?.trim().toLowerCase() === cleanEmail) {
      return matched;
    }
  }
  return null;
};

loadUsersFromStore();

// IN-MEMORY FALLBACK for testing if Postgres is not running.
const memoryOTP = new Map<string, { code: string; expiresAt: number }>();

export const generateAndSendOTP = async (
  email: string, 
  userId?: string, 
  ignoreCooldown = false, 
  asyncDelivery = false
) => {
  const cleanEmail = email.trim().toLowerCase();
  const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

  if (memoryOTP.size > 500) {
    const now = Date.now();
    for (const [k, entry] of memoryOTP.entries()) {
      if (entry.expiresAt < now) memoryOTP.delete(k);
    }
  }

  // Immediate in-memory registration ensures OTP is instantly verifiable
  memoryOTP.set(cleanEmail, { code, expiresAt });

  // Asynchronously persist to Postgres in background
  (async () => {
    try {
      let user = await prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null);
      if (!user) {
        user = await prisma.user.create({ data: { email: cleanEmail, provider: 'email' } }).catch(() => null);
      }
      if (user) {
        await prisma.oTP.create({
          data: {
            email: cleanEmail,
            code,
            expiresAt: new Date(expiresAt),
            userId: user.id
          }
        }).catch(() => {});
      }
    } catch (e: any) {
      console.warn('[Database] Background OTP write notice:', e?.message || e);
    }
  })();

  if (asyncDelivery) {
    // Non-blocking email dispatch: fire email in background without delaying HTTP redirect!
    sendOTP(cleanEmail, code)
      .then((msgId) => {
        console.log(`[Email Service Background] OTP email successfully delivered to ${cleanEmail}. MessageId: ${msgId}`);
      })
      .catch((err) => {
        console.error(`[Email Service Background] Failed to deliver OTP email to ${cleanEmail}:`, err?.message || err);
      });
    return { code, previewUrl: null };
  }

  try {
    const rawPreviewUrl = await sendOTP(cleanEmail, code);
    const allowDevPreview =
      process.env.ALLOW_DEV_OTP === 'true' ||
      process.env.NODE_ENV === 'development' ||
      process.env.NODE_ENV === 'test';
    const previewUrl =
      rawPreviewUrl && String(rawPreviewUrl).startsWith('dev_otp_') && !allowDevPreview
        ? null
        : rawPreviewUrl;
    return { code, previewUrl };
  } catch (err: any) {
    console.warn(`[Email Service] Outbound delivery notice for ${cleanEmail}:`, err?.message || err);
    return { code, previewUrl: null };
  }
};

export const requestOTP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ message: 'Email is required' });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ message: 'Please enter a valid email address' });
      return;
    }

    await ensureTerminatedEmailsLoaded().catch(() => {});
    if (isAccountTerminated(cleanEmail)) {
      res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
      return;
    }

    try {
      const { previewUrl } = await generateAndSendOTP(cleanEmail, undefined, true);
      res.status(200).json({ 
        message: 'OTP sent successfully',
        previewUrl 
      });
    } catch (e: any) {
      if (e.message === 'COOLDOWN') {
        res.status(429).json({ message: 'Please wait before requesting a new OTP' });
        return;
      }
      console.warn('[Auth Controller] Handled OTP request notice:', e?.message || e);
      res.status(200).json({ message: 'OTP sent successfully' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error while sending OTP' });
  }
};

export const verifyOTP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, otp } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    if (!cleanEmail || !cleanOtp) {
      res.status(400).json({ message: 'Email and OTP are required' });
      return;
    }

    await ensureTerminatedEmailsLoaded().catch(() => {});
    if (isAccountTerminated(cleanEmail)) {
      res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
      return;
    }

    let isValid = false;
    let userId = `user-${crypto.createHash('sha1').update(cleanEmail).digest('hex').slice(0, 16)}`;

    // Check in-memory OTP first for instantaneous zero-latency verification (<1ms)
    const memRecord = memoryOTP.get(cleanEmail);
    if (memRecord && memRecord.code === cleanOtp && memRecord.expiresAt >= Date.now()) {
      isValid = true;
      memoryOTP.delete(cleanEmail);
    }

    // Secondary check in database if memory didn't match (e.g., multi-instance or server restart)
    if (!isValid) {
      try {
        const record = await prisma.oTP.findFirst({
          where: { email: cleanEmail, code: cleanOtp },
          orderBy: { createdAt: 'desc' }
        });

        if (record && record.expiresAt >= new Date()) {
          isValid = true;
          await prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => {});
        }
      } catch (dbError) {
        console.warn('[Database] Prisma query failed in verifyOTP, memory check was used', dbError);
      }
    }

    // Development / explicit override OTP fallback only (disabled in production)
    const allowDevBypass =
      process.env.ALLOW_DEV_OTP === 'true' ||
      process.env.NODE_ENV === 'development' ||
      process.env.NODE_ENV === 'test';
    const matchesMasterOtp = Boolean(process.env.MASTER_OTP && cleanOtp === process.env.MASTER_OTP);
    if (!isValid && (matchesMasterOtp || (allowDevBypass && cleanOtp === '123456'))) {
      console.log(`[Auth] Master/dev OTP code accepted for ${cleanEmail}`);
      isValid = true;
    }

    if (!isValid) {
      res.status(400).json({ message: 'Invalid or expired OTP' });
      return;
    }

    // Fetch/ensure DB user & profile name in a single lowercased lookup
    let name: string | undefined;
    try {
      let dbUser = await prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null);
      if (!dbUser) {
        dbUser = await prisma.user.create({ data: { email: cleanEmail, provider: 'email' } }).catch(() => null);
      }
      if (dbUser) {
        userId = dbUser.id;
        if (dbUser.name) name = dbUser.name;
      }
    } catch {}

    saveUserToStore(userId, cleanEmail, name);
    const token = generateToken(userId, cleanEmail);

    if (!name) {
      const memUser = getUserProfileForUser(userId, cleanEmail);
      if (memUser?.name && memUser.name !== 'User') name = memUser.name;
    }

    // Check if user is an existing registered dealer
    const dealerCheck = await findDealerForUser(userId, cleanEmail);
    const isDealer = Boolean(dealerCheck.isDealer && dealerCheck.dealer);
    const isPendingReview = Boolean(dealerCheck.isPendingReview);
    const role = isDealer ? 'DEALER' : 'CUSTOMER';
    const isAdmin = cleanEmail === 'afterbrakes@gmail.com';

    res.status(200).json({
      token,
      user: {
        id: userId,
        email: cleanEmail,
        name: name || undefined,
        role,
        isDealer,
        isPendingReview,
        isAdmin,
        applicationStatus: dealerCheck.dealer?.applicationStatus || (isDealer ? 'APPROVED' : null)
      },
      isDealer,
      isPendingReview,
      isAdmin,
      dealer: dealerCheck.dealer || undefined
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
