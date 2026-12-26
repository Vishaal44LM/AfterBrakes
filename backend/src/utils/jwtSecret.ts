import crypto from 'crypto';

/**
 * Sessions must never be signed with a value that is readable in the source code.
 * If JWT_SECRET is missing, a random one is used: the API stays up and safe, but
 * everyone has to sign in again after each restart until JWT_SECRET is configured.
 */
export function ensureJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  console.error('[Security] JWT_SECRET is not set. Using a temporary secret: users will be signed out on every restart. Set JWT_SECRET now.');
  process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
  return process.env.JWT_SECRET;
}
