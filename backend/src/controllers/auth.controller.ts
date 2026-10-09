import { Request, Response } from 'express';
import { prisma } from '../utils/prisma';
import { generateToken } from '../utils/jwt';
import { sendOTP } from '../utils/email';

const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

// IN-MEMORY FALLBACK for testing if Postgres is not running.
const memoryOTP = new Map<string, { code: string; expiresAt: number }>();

export const generateAndSendOTP = async (email: string, userId?: string, ignoreCooldown = false) => {
  const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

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
    console.warn('[Database] Prisma failed to connect or write. Using in-memory fallback for testing.', error.message);
    
    if (!ignoreCooldown) {
      const recent = memoryOTP.get(email);
      if (recent && Date.now() - (recent.expiresAt - OTP_EXPIRY_MS) < OTP_COOLDOWN_MS) {
        throw new Error('COOLDOWN');
      }
    }
    memoryOTP.set(email, { code, expiresAt });
  }

  const previewUrl = await sendOTP(email, code);
  return previewUrl;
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
        await prisma.oTP.deleteMany({ where: { email } });
        const user = await prisma.user.findUnique({ where: { email } });
        if (user) userId = user.id;
      }
    } catch (dbError) {
      // In-memory fallback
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

    const token = generateToken(userId);
    res.status(200).json({ token, user: { id: userId, email } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
