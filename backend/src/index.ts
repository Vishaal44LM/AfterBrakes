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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
