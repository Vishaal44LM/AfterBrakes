import 'dotenv/config';

if ((process.stdout as any)._handle?.setBlocking) {
  (process.stdout as any)._handle.setBlocking(true);
}
if ((process.stderr as any)._handle?.setBlocking) {
  (process.stderr as any)._handle.setBlocking(true);
}
console.log(`[BOOT] Backend starting up on Node ${process.version} (PID: ${process.pid}, PORT: ${process.env.PORT || 5001})`);

import express from 'express';
import cors from 'cors';
import { ensureJwtSecret } from './utils/jwtSecret';
import authRoutes from './routes/auth.routes';
import deliveryRoutes from './routes/delivery.routes';
import dealerRoutes, { marketplaceAvailable, memoryDealers, refreshMarketplace } from './routes/dealer.routes';
import poolingRoutes, { poolingLoaded, poolingRides, refreshPoolingStore } from './routes/pooling.routes';
import adminRoutes from './routes/admin.routes';
import documentRoutes from './routes/documents.routes';
import passport from './utils/passport';
import { startLiveFuelPriceSync } from './utils/liveFuelPrices';

ensureJwtSecret();
const app = express();
startLiveFuelPriceSync();

// --- CORS Configuration ---
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5001',
  'https://after-brakes.onrender.com',
  'https://api.afterbrakes.in',
  'https://afterbrakes.in',
  'https://www.afterbrakes.in',
];

// Also allow any origin set via FRONTEND_URL env var
if (process.env.FRONTEND_URL) {
  const fe = process.env.FRONTEND_URL.trim().replace(/\/$/, '');
  if (!allowedOrigins.includes(fe)) allowedOrigins.push(fe);
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, Render health checks)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      console.warn(`[CORS] Blocked request from origin: ${origin}`);
      return callback(new Error(`CORS: Origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400, // phones remember this permission, instead of asking again before every request
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-dealer-id', 'x-branch-id', 'x-custom-origin'],
  })
);

app.use(express.json({ limit: '20mb' }));
app.use(passport.initialize());

import { AFTERBRAKES_EMAIL_COVER_BASE64 } from './assets/emailCoverBase64';
import { AFTERBRAKES_EMAIL_LOGO_BASE64 } from './assets/emailLogoBase64';

app.get(['/email-logo.png', '/email-cover.png', '/assets/email-logo.png', '/assets/email-cover.png', '/api/email-logo.png', '/api/email-cover.png'], (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Access-Control-Allow-Origin', '*');
  const imgBuffer = Buffer.from(AFTERBRAKES_EMAIL_LOGO_BASE64, 'base64');
  res.status(200).send(imgBuffer);
});

app.get(['/email-cover.jpg', '/email-logo.jpg', '/assets/email-cover.jpg', '/assets/email-logo.jpg', '/api/email-cover.jpg', '/api/email-logo.jpg'], (req, res) => {
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Access-Control-Allow-Origin', '*');
  const imgBuffer = Buffer.from(AFTERBRAKES_EMAIL_COVER_BASE64, 'base64');
  res.status(200).send(imgBuffer);
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/', (req, res) => {
  res.status(200).json({ name: 'After Brakes API', status: 'online', version: '1.0.0' });
});

app.get('/robots.txt', (req, res) => {
  const siteOrigin = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');
  res.type('text/plain').status(200).send(
    [
      'User-agent: *',
      'Allow: /',
      'Allow: /auth',
      'Allow: /car-bike-rentals',
      'Allow: /student-pooling',
      'Allow: /legal',
      'Allow: /dealer/legal',
      'Allow: /pooling/legal',
      'Allow: /shop/',
      'Allow: /pooling/ride/',
      'Disallow: /admin',
      'Disallow: /api/',
      'Disallow: /explore',
      'Disallow: /payment',
      'Disallow: /bookings',
      'Disallow: /wishlists',
      'Disallow: /chat',
      'Disallow: /profile',
      'Disallow: /dealer/dashboard',
      'Disallow: /dealer/onboard',
      'Disallow: /pooling/dashboard',
      'Disallow: /pooling/onboard',
      'Disallow: /invoice-preview',
      'Disallow: /404',
      `Sitemap: ${siteOrigin}/sitemap.xml`,
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const siteOrigin = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const entries: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
    { loc: `${siteOrigin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${siteOrigin}/student-pooling`, lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: `${siteOrigin}/car-bike-rentals`, lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: `${siteOrigin}/auth`, lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { loc: `${siteOrigin}/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: `${siteOrigin}/dealer/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: `${siteOrigin}/pooling/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
  ];

  for (const dealer of memoryDealers.values()) {
    if (dealer.applicationStatus === 'APPROVED') {
      entries.push({
        loc: `${siteOrigin}/shop/${encodeURIComponent(dealer.id)}`,
        lastmod: today,
        changefreq: 'daily',
        priority: '0.8',
      });
    }
  }

  for (const ride of poolingRides.values()) {
    if (ride.status === 'ACTIVE' && ride.availableSeats > 0) {
      entries.push({
        loc: `${siteOrigin}/pooling/ride/${encodeURIComponent(ride.id)}`,
        lastmod: today,
        changefreq: 'daily',
        priority: '0.6',
      });
    }
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries
      .map(
        (e) =>
          `  <url>\n` +
          `    <loc>${escapeXml(e.loc)}</loc>\n` +
          `    <lastmod>${e.lastmod}</lastmod>\n` +
          `    <changefreq>${e.changefreq}</changefreq>\n` +
          `    <priority>${e.priority}</priority>\n` +
          `  </url>`
      )
      .join('\n') +
    `\n</urlset>`;

  res.type('application/xml').status(200).send(xml);
});

app.get(['/privacy', '/privacy-policy', '/terms', '/terms-and-conditions'], (_req, res) => {
  const siteOrigin = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');
  res.redirect(301, `${siteOrigin}/legal`);
});

app.get(['/home', '/find-rides'], (_req, res) => {
  const siteOrigin = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');
  res.redirect(301, `${siteOrigin}/explore`);
});

app.use('/api/auth', authRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/dealer', dealerRoutes);
app.use('/api/dealers', dealerRoutes);
app.use('/api/pooling', poolingRoutes);
app.use('/api/bookings', dealerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/documents', documentRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Resource not found' });
});

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 5001;
const HOST = '0.0.0.0';

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Unhandled Rejection at:', promise, 'reason:', reason);
});

console.log(`[BOOT] Attempting to bind server to ${HOST}:${PORT}...`);

// Keeps trying while the database wakes up, so nobody has to open the app twice after a restart.
async function loadStores() {
  for (let attempt = 0; attempt < 20 && !(marketplaceAvailable() && poolingLoaded()); attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 1500));
    await Promise.allSettled([refreshMarketplace(), refreshPoolingStore()]);
  }
}

const server = app.listen(PORT, HOST, () => {
  console.log(`[Server] After Brakes API successfully bound to http://${HOST}:${PORT}`);
  // Pre-hydrate marketplace & pooling memory stores at boot so first user taps hit RAM cleanly
  void loadStores();
});

server.on('error', (err: any) => {
  console.error('[Server] Fatal server error during listen:', err);
  process.exit(1);
});

