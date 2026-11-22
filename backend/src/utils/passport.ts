import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from './prisma';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'mock_client_id';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'mock_client_secret';

const googleOAuth = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);

async function saveGoogleUser(email: string, name?: string, picture?: string) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      prisma.user.upsert({
        where: { email },
        update: {
          ...(name ? { name } : {}),
          ...(picture ? { picture } : {}),
          provider: 'google',
        },
        create: { email, name, picture, provider: 'google' },
      }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('DB_TIMEOUT')), 2000);
      }),
    ]);
  } catch (error: any) {
    console.warn('[Google OAuth] Profile upsert did not complete:', error?.message);
    return { id: `google_${Buffer.from(email).toString('hex').slice(0, 16)}`, email, name };
  } finally {
    clearTimeout(timeout);
  }
}

export async function exchangeGooglePopupCode(code: string, origin: string) {
  // For GIS popup authorization codes, Google expects the calling page's origin.
  const { tokens } = await googleOAuth.getToken({ code, redirect_uri: origin });
  if (!tokens.id_token) throw new Error('Missing Google ID token');
  const ticket = await googleOAuth.verifyIdToken({
    idToken: tokens.id_token,
    audience: GOOGLE_CLIENT_ID,
  });
  const profile = ticket.getPayload();
  if (!profile?.email_verified || !profile.email) throw new Error('Google email is unverified');
  return saveGoogleUser(profile.email.trim().toLowerCase(), profile.name, profile.picture);
}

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

        return done(null, await saveGoogleUser(email, name, picture));
      } catch (error) {
        console.error('[Google OAuth] Strategy error:', error);
        return done(error as Error);
      }
    }
  )
);

export default passport;
