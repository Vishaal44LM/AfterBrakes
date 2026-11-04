import jwt from 'jsonwebtoken';

export const generateToken = (userId: string, email?: string) => {
  return jwt.sign({ id: userId, email }, process.env.JWT_SECRET || 'fallback_secret', { expiresIn: '30d' });
};
