import jwt from 'jsonwebtoken';

const DEV_ONLY_SECRET = 'afterbrakes-local-dev-secret-do-not-use-in-prod';

export const getJwtSecret = (): string => {
  const envSecret = (process.env.JWT_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production.');
  }
  return DEV_ONLY_SECRET;
};

export const generateToken = (userId: string, email?: string) => {
  return jwt.sign({ id: userId, email }, getJwtSecret(), { expiresIn: '30d' });
};
