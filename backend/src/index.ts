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
import authRoutes from './routes/auth.routes';
import deliveryRoutes from './routes/delivery.routes';
import dealerRoutes, { refreshMarketplace } from './routes/dealer.routes';
import poolingRoutes, { refreshPoolingStore } from './routes/pooling.routes';
import adminRoutes from './routes/admin.routes';
import passport from './utils/passport';
import rateLimiter from './rateLimiter';

const app = express();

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
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-dealer-id', 'x-branch-id', 'x-custom-origin'],
  })
);

app.use(express.json({ limit: '20mb' }));
app.use(passport.initialize());
app.use(rateLimiter);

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

app.use('/api/auth', authRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/dealer', dealerRoutes);
app.use('/api/dealers', dealerRoutes);
app.use('/api/pooling', poolingRoutes);
app.use('/api/bookings', dealerRoutes);
app.use('/api/admin', adminRoutes);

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

const server = app.listen(PORT, HOST, () => {
  console.log(`[Server] After Brakes API successfully bound to http://${HOST}:${PORT}`);
  // Pre-hydrate marketplace & pooling memory stores at boot so first user taps hit RAM cleanly
  void Promise.allSettled([refreshMarketplace(), refreshPoolingStore()]);
});

server.on('error', (err: any) => {
  console.error('[Server] Fatal server error during listen:', err);
  process.exit(1);
});

