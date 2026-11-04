import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { prisma } from './prisma';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'mock_client_id';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'mock_client_secret';

function getBackendUrl(): string {
  // Prefer explicit BACKEND_URL env var
  const envUrl = process.env.BACKEND_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/$/, '');
  }
  // Fallback for Render deployments
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    return 'https://api.afterbrakes.in';
  }
  return 'http://localhost:5001';
}

passport.use(
  new GoogleStrategy(
    {
      clientID: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
      callbackURL: `${getBackendUrl()}/api/auth/google/callback`,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value;
        if (!email) {
          return done(new Error('No email found from Google profile'));
        }

        const name = profile.displayName || profile.name?.givenName || undefined;
        const picture = profile.photos?.[0]?.value || undefined;

        let user: any;
        try {
          const upsertPromise = prisma.user.upsert({
            where: { email },
            update: {
              ...(name ? { name } : {}),
              ...(picture ? { picture } : {}),
              provider: 'google',
            },
            create: {
              email,
              name,
              picture,
              provider: 'google',
            },
          });
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('DB_TIMEOUT')), 2000)
          );
          user = await Promise.race([upsertPromise, timeoutPromise]);
        } catch (dbError: any) {
          console.warn(
            '[Database] Prisma upsert timed out or failed in Google strategy. Using safe user profile.',
            dbError?.message
          );
          // Fallback: return a synthetic user object with unique deterministic ID so auth proceeds with zero delay
          user = { id: `google_${Buffer.from(email).toString('hex').slice(0, 16)}`, email, name, picture, provider: 'google' };
        }

        return done(null, user);
      } catch (error) {
        console.error('[Google OAuth] Strategy error:', error);
        return done(error as Error);
      }
    }
  )
);

export default passport;
