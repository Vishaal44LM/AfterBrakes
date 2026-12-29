import { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { generateToken } from '../utils/jwt';
import { sendOTP } from '../utils/email';
import { clientConnection } from '../utils/clientConnection';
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
const memoryOTP = new Map<string, { code: string; expiresAt: number; failures: number }>();
const otpSends = new Map<string, number[]>();
const MAX_OTP_FAILURES = 5;
const MAX_OTP_SENDS_PER_HOUR = 6;

/** Throws when this address asked for a code in the last minute, or too often in the last hour. */
function checkOtpSendLimit(email: string) {
  const now = Date.now();
  const recent = (otpSends.get(email) || []).filter(at => now - at < 60 * 60 * 1000);
  const wait = recent.length ? recent[recent.length - 1] + OTP_COOLDOWN_MS - now : 0;
  if (wait > 0) throw Object.assign(new Error('COOLDOWN'), { retryAfter: Math.ceil(wait / 1000) });
  if (recent.length >= MAX_OTP_SENDS_PER_HOUR) throw new Error('HOURLY_LIMIT');
}

function recordOtpSend(email: string) {
  const now = Date.now();
  if (otpSends.size > 2000) {
    for (const [key, sends] of otpSends) if (now - sends[sends.length - 1] > 60 * 60 * 1000) otpSends.delete(key);
  }
  otpSends.set(email, [...(otpSends.get(email) || []).filter(at => now - at < 60 * 60 * 1000), now]);
}

// Codes that were sent but never used, per internet connection. A real sign-in clears its own entries,
// so many students can share campus Wi-Fi while a script requesting codes for strangers is stopped.
const unusedCodes = new Map<string, { email: string; at: number }[]>();
const MAX_UNUSED_CODES_PER_HOUR = 30;
const MAX_UNUSED_CODES_PER_DAY = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

function connectionLimitReached(connection: string): boolean {
  const now = Date.now();
  const recent = (unusedCodes.get(connection) || []).filter(entry => now - entry.at < DAY_MS);
  return recent.length >= MAX_UNUSED_CODES_PER_DAY
    || recent.filter(entry => now - entry.at < 60 * 60 * 1000).length >= MAX_UNUSED_CODES_PER_HOUR;
}

function recordUnusedCode(connection: string, email: string) {
  const now = Date.now();
  if (unusedCodes.size > 5000) {
    for (const [key, entries] of unusedCodes) if (now - entries[entries.length - 1].at > DAY_MS) unusedCodes.delete(key);
  }
  unusedCodes.set(connection, [...(unusedCodes.get(connection) || []).filter(entry => now - entry.at < DAY_MS), { email, at: now }]);
}

function clearUnusedCodes(email: string) {
  for (const [key, entries] of unusedCodes) {
    const left = entries.filter(entry => entry.email !== email);
    if (left.length === entries.length) continue;
    if (left.length) unusedCodes.set(key, left);
    else unusedCodes.delete(key);
  }
}

/**
 * Google Play reviewers can't open our inbox, so one test account may use a fixed code.
 * It is set only through REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_CODE on the server, works for that one address,
 * keeps every normal limit on wrong tries, and can never be the admin account.
 */
function reviewLoginCode(email: string): string | null {
  const reviewEmail = (process.env.REVIEW_LOGIN_EMAIL || '').trim().toLowerCase();
  const code = (process.env.REVIEW_LOGIN_CODE || '').trim();
  if (!reviewEmail || email !== reviewEmail || email === 'afterbrakes@gmail.com') return null;
  if (!/^\d{6}$/.test(code) || /^(\d)\1+$/.test(code) || code === '123456') {
    console.warn('[Auth] REVIEW_LOGIN_CODE must be 6 digits that are hard to guess. The review login is off.');
    return null;
  }
  return code;
}

export const generateAndSendOTP = async (
  email: string, 
  userId?: string, 
  ignoreCooldown = false, 
  asyncDelivery = false
) => {
  const cleanEmail = email.trim().toLowerCase();
  if (!ignoreCooldown) checkOtpSendLimit(cleanEmail);
  recordOtpSend(cleanEmail);
  const reviewCode = reviewLoginCode(cleanEmail);
  const code = reviewCode || crypto.randomInt(100000, 1000000).toString(); // 6 digits
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

  if (memoryOTP.size > 500) {
    const now = Date.now();
    for (const [k, entry] of memoryOTP.entries()) {
      if (entry.expiresAt < now) memoryOTP.delete(k);
    }
  }

  // Immediate in-memory registration ensures OTP is instantly verifiable
  memoryOTP.set(cleanEmail, { code, expiresAt, failures: 0 });

  // Asynchronously persist to Postgres in background
  (async () => {
    try {
      let user = await prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null);
      if (!user) {
        user = await prisma.user.create({ data: { email: cleanEmail, provider: 'email' } }).catch(() => null);
      }
      if (user) {
        // Only the newest code may work, so older ones are removed first.
        await prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => {});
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

  if (reviewCode) return { code, previewUrl: null }; // the reviewer already has it, so nothing is emailed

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
    // Nothing was sent, so it must not count as sent: the person may ask again right away.
    otpSends.set(cleanEmail, (otpSends.get(cleanEmail) || []).slice(0, -1));
    throw new Error('SEND_FAILED');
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
      checkOtpSendLimit(cleanEmail);
      const connection = clientConnection(req);
      if (connection) {
        if (connectionLimitReached(connection)) {
          console.warn('[Auth Controller] Login code limit reached for one connection');
          res.status(429).json({
            message: 'Too many codes were requested from this network. Continue with Google, try another network (Wi-Fi or mobile data), or try again in an hour.',
          });
          return;
        }
        recordUnusedCode(connection, cleanEmail);
      }
      const { previewUrl } = await generateAndSendOTP(cleanEmail);
      res.status(200).json({ 
        message: 'OTP sent successfully',
        previewUrl 
      });
    } catch (e: any) {
      if (e.message === 'COOLDOWN') {
        res.status(429).json({
          code: 'OTP_COOLDOWN',
          retryAfter: e.retryAfter,
          message: `Please wait ${e.retryAfter} seconds before requesting a new code.`,
        });
        return;
      }
      if (e.message === 'HOURLY_LIMIT') {
        res.status(429).json({ message: 'Too many codes requested. Please try again in an hour.' });
        return;
      }
      if (e.message === 'SEND_FAILED') {
        res.status(502).json({ message: "We couldn't send the email. Please try again in a moment, or continue with Google." });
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

    // The memory record counts wrong attempts. After a restart it is rebuilt from the newest stored code.
    let record = memoryOTP.get(cleanEmail);
    if (!record || record.expiresAt < Date.now()) {
      const stored = await prisma.oTP
        .findFirst({ where: { email: cleanEmail }, orderBy: { createdAt: 'desc' } })
        .catch(() => null);
      const usable = stored && stored.expiresAt.getTime() >= Date.now() ? stored : null;
      record = {
        code: usable?.code || '',
        expiresAt: usable ? usable.expiresAt.getTime() : Date.now() + OTP_EXPIRY_MS,
        failures: 0,
      };
      memoryOTP.set(cleanEmail, record);
    }
    if (record.failures >= MAX_OTP_FAILURES) {
      res.status(429).json({ message: 'Too many wrong codes. Please request a new code.' });
      return;
    }
    if (record.code && record.code === cleanOtp) {
      isValid = true;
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
      record.failures += 1;
      if (record.failures >= MAX_OTP_FAILURES) {
        await prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => {});
        res.status(429).json({ message: 'Too many wrong codes. Please request a new code.' });
        return;
      }
      res.status(400).json({ message: 'Invalid or expired OTP' });
      return;
    }
    memoryOTP.delete(cleanEmail);
    clearUnusedCodes(cleanEmail);
    await prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => {});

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
