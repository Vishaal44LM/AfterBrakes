"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const delivery_routes_1 = __importDefault(require("./routes/delivery.routes"));
const dealer_routes_1 = __importDefault(require("./routes/dealer.routes"));
const passport_1 = __importDefault(require("./utils/passport"));
const rateLimiter_1 = __importDefault(require("./rateLimiter"));
const app = (0, express_1.default)();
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
    if (!allowedOrigins.includes(fe))
        allowedOrigins.push(fe);
}
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, Render health checks)
        if (!origin)
            return callback(null, true);
        if (allowedOrigins.includes(origin))
            return callback(null, true);
        console.warn(`[CORS] Blocked request from origin: ${origin}`);
        return callback(new Error(`CORS: Origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-dealer-id', 'x-branch-id', 'x-custom-origin'],
}));
app.use(express_1.default.json({ limit: '20mb' }));
app.use(passport_1.default.initialize());
app.use(rateLimiter_1.default);
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.get('/', (req, res) => {
    res.status(200).json({ name: 'After Brakes API', status: 'online', version: '1.0.0' });
});
app.use('/api/auth', auth_routes_1.default);
app.use('/api/delivery', delivery_routes_1.default);
app.use('/api/dealer', dealer_routes_1.default);
app.use('/api/dealers', dealer_routes_1.default);
app.use('/api/bookings', dealer_routes_1.default);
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
