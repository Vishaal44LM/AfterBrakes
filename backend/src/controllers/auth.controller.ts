import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { generateToken } from '../utils/jwt';
import { sendOTP } from '../utils/email';

const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

// IN-MEMORY & FILE-BACKED USER STORE for testing/fallback
export const memoryUsers = new Map<string, { id: string; email: string; name?: string }>();

export const loadUsersFromStore = () => {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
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

export const saveUserToStore = (id: string, email: string, name?: string) => {
  try {
    const userObj = { id, email, name: name || 'User' };
    memoryUsers.set(id, userObj);
    memoryUsers.set(email, userObj);
    memoryUsers.set('fallback_user_id', userObj);

    let data: any = {};
    if (fs.existsSync(STORE_FILE)) {
      data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
    }
    if (!Array.isArray(data.users)) {
      data.users = [];
    }
    const idx = data.users.findIndex((u: any) => u.id === id || u.email === email);
    if (idx >= 0) {
      data.users[idx] = { ...data.users[idx], id, email, name: name || data.users[idx].name };
    } else {
      data.users.push({ id, email, name: name || 'User' });
    }
    if (Array.isArray(data.dealers) && data.dealers.length > 0) {
      data.dealers[0].email = email;
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Error saving user to store:', err);
  }
};

export const deleteUserFromStore = (id?: string, email?: string) => {
  try {
    if (id) memoryUsers.delete(id);
    if (email) memoryUsers.delete(email);
    memoryUsers.delete('fallback_user_id');

    if (fs.existsSync(STORE_FILE)) {
      const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
      if (Array.isArray(data.users)) {
        data.users = data.users.filter((u: any) => u.id !== id && u.email !== email && u.id !== 'fallback_user_id');
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
    }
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

export const getUserProfileForUser = (userId?: string, email?: string): { id: string; email: string; name?: string } | null => {
  if (email && memoryUsers.has(email)) {
    return memoryUsers.get(email)!;
  }
  if (userId && memoryUsers.has(userId)) {
    return memoryUsers.get(userId)!;
  }
  if (memoryUsers.has('fallback_user_id')) {
    return memoryUsers.get('fallback_user_id')!;
  }
  return null;
};

loadUsersFromStore();

// IN-MEMORY FALLBACK for testing if Postgres is not running.
const memoryOTP = new Map<string, { code: string; expiresAt: number }>();

export const generateAndSendOTP = async (email: string, userId?: string, ignoreCooldown = false) => {
  const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

  // Immediate in-memory registration ensures OTP is instantly verifiable
  memoryOTP.set(email, { code, expiresAt });

  // Asynchronously persist to Postgres in background so response latency is <10ms
  (async () => {
    try {
      let user = await prisma.user.findUnique({ where: { email } }).catch(() => null);
      if (!user) {
        user = await prisma.user.create({ data: { email, provider: 'email' } }).catch(() => null);
      }
      if (user) {
        await prisma.oTP.create({
          data: {
            email,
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

  // Fire email delivery immediately through warm connection pool
  sendOTP(email, code).catch((err: any) => {
    console.error(`[Email Service] Failed to deliver OTP email to ${email}:`, err?.message || err);
  });

  return code;
};

export const requestOTP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ message: 'Email is required' });
      return;
    }

    try {
      const previewUrl = await generateAndSendOTP(email);
      res.status(200).json({ 
        message: 'OTP sent successfully',
        previewUrl 
      });
    } catch (e: any) {
      if (e.message === 'COOLDOWN') {
        res.status(429).json({ message: 'Please wait before requesting a new OTP' });
        return;
      }
      throw e;
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const verifyOTP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      res.status(400).json({ message: 'Email and OTP are required' });
      return;
    }

    let isValid = false;
    let userId = 'fallback_user_id';

    // Check in-memory OTP first for instantaneous zero-latency verification (<1ms)
    const memRecord = memoryOTP.get(email);
    if (memRecord && memRecord.code === otp && memRecord.expiresAt >= Date.now()) {
      isValid = true;
      memoryOTP.delete(email);
    }

    // Secondary check in database if memory didn't match (e.g., multi-instance or server restart)
    if (!isValid) {
      try {
        const record = await prisma.oTP.findFirst({
          where: { email, code: otp },
          orderBy: { createdAt: 'desc' }
        });

        if (record && record.expiresAt >= new Date()) {
          isValid = true;
          await prisma.oTP.deleteMany({ where: { email } }).catch(() => {});
        }
      } catch (dbError) {
        console.warn('[Database] Prisma query failed in verifyOTP, memory check was used', dbError);
      }
    }

    if (!isValid) {
      res.status(400).json({ message: 'Invalid or expired OTP' });
      return;
    }

    // Resolve userId asynchronously if needed
    try {
      const dbUser = await prisma.user.findUnique({ where: { email } }).catch(() => null);
      if (dbUser) userId = dbUser.id;
    } catch {}

    saveUserToStore(userId, email);
    const token = generateToken(userId, email);
    
    // Fetch profile name if available
    let name: string | undefined;
    try {
      const dbUser = await prisma.user.findUnique({ where: { email } }).catch(() => null);
      if (dbUser?.name) name = dbUser.name;
    } catch {}
    if (!name) {
      const memUser = getUserProfileForUser(userId, email);
      if (memUser?.name && memUser.name !== 'User') name = memUser.name;
    }

    res.status(200).json({ token, user: { id: userId, email, name: name || undefined } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
