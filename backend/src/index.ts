import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.routes';
import deliveryRoutes from './routes/delivery.routes';
import dealerRoutes from './routes/dealer.routes';
import passport from './utils/passport';
import rateLimiter from './rateLimiter';

const app = express();

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(passport.initialize());
app.use(rateLimiter);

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
app.use('/api/bookings', dealerRoutes);

const PORT = Number(process.env.PORT) || 5001;
const HOST = '0.0.0.0';

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Unhandled Rejection at:', promise, 'reason:', reason);
});

app.listen(PORT, HOST, () => {
  console.log(`[Server] After Brakes API successfully bound to http://${HOST}:${PORT}`);
});

