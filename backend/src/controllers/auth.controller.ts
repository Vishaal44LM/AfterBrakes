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

  // Always register in memory store immediately for zero-latency verification
  memoryOTP.set(email, { code, expiresAt });

  try {
    if (!ignoreCooldown) {
      const recentOTP = await prisma.oTP.findFirst({
        where: { email },
        orderBy: { createdAt: 'desc' }
      });

      if (recentOTP && new Date().getTime() - recentOTP.createdAt.getTime() < OTP_COOLDOWN_MS) {
        throw new Error('COOLDOWN');
      }
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({ data: { email, provider: 'email' } });
    }

    await prisma.oTP.create({
      data: {
        email,
        code,
        expiresAt: new Date(expiresAt),
        userId: user.id
      }
    });
  } catch (error: any) {
    if (error.message === 'COOLDOWN') throw error;
    console.warn('[Database] Prisma write failed or timed out. In-memory OTP store is active.', error.message);
  }

  // Dispatch email delivery asynchronously in the background so the HTTP response is instantaneous (<50ms)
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

    try {
      const record = await prisma.oTP.findFirst({
        where: { email, code: otp },
        orderBy: { createdAt: 'desc' }
      });

      if (record && record.expiresAt >= new Date()) {
        isValid = true;
        await prisma.oTP.deleteMany({ where: { email } }).catch(() => {});
        const user = await prisma.user.findUnique({ where: { email } }).catch(() => null);
        if (user) userId = user.id;
      }
    } catch (dbError) {
      console.warn('[Database] Prisma query failed in verifyOTP, checking memory fallback', dbError);
    }

    // Fallback to in-memory store if DB did not match
    if (!isValid) {
      const record = memoryOTP.get(email);
      if (record && record.code === otp && record.expiresAt >= Date.now()) {
        isValid = true;
        memoryOTP.delete(email);
      }
    }

    if (!isValid) {
      res.status(400).json({ message: 'Invalid or expired OTP' });
      return;
    }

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
