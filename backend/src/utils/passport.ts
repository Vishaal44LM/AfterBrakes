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
    return 'https://after-brakes.onrender.com';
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

        let user;
        try {
          // Upsert: update name/picture if user already exists (e.g. signed up via email OTP before)
          user = await prisma.user.upsert({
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
        } catch (dbError: any) {
          console.warn(
            '[Database] Prisma upsert failed in Google strategy. Using fallback user.',
            dbError?.message
          );
          // Fallback: return a synthetic user object so auth can still proceed
          user = { id: 'fallback_google_user_id', email, name, picture, provider: 'google' };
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
