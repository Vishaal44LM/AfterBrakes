"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
if ((_a = process.stdout._handle) === null || _a === void 0 ? void 0 : _a.setBlocking) {
    process.stdout._handle.setBlocking(true);
}
if ((_b = process.stderr._handle) === null || _b === void 0 ? void 0 : _b.setBlocking) {
    process.stderr._handle.setBlocking(true);
}
console.log(`[BOOT] Backend starting up on Node ${process.version} (PID: ${process.pid}, PORT: ${process.env.PORT || 5001})`);
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const jwtSecret_1 = require("./utils/jwtSecret");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const delivery_routes_1 = __importDefault(require("./routes/delivery.routes"));
const dealer_routes_1 = __importStar(require("./routes/dealer.routes"));
const pooling_routes_1 = __importStar(require("./routes/pooling.routes"));
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const documents_routes_1 = __importDefault(require("./routes/documents.routes"));
const passport_1 = __importDefault(require("./utils/passport"));
const rateLimiter_1 = __importDefault(require("./rateLimiter"));
const liveFuelPrices_1 = require("./utils/liveFuelPrices");
(0, jwtSecret_1.ensureJwtSecret)();
const app = (0, express_1.default)();
(0, liveFuelPrices_1.startLiveFuelPriceSync)();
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
const emailCoverBase64_1 = require("./assets/emailCoverBase64");
const emailLogoBase64_1 = require("./assets/emailLogoBase64");
app.get(['/email-logo.png', '/email-cover.png', '/assets/email-logo.png', '/assets/email-cover.png', '/api/email-logo.png', '/api/email-cover.png'], (req, res) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const imgBuffer = Buffer.from(emailLogoBase64_1.AFTERBRAKES_EMAIL_LOGO_BASE64, 'base64');
    res.status(200).send(imgBuffer);
});
app.get(['/email-cover.jpg', '/email-logo.jpg', '/assets/email-cover.jpg', '/assets/email-logo.jpg', '/api/email-cover.jpg', '/api/email-logo.jpg'], (req, res) => {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const imgBuffer = Buffer.from(emailCoverBase64_1.AFTERBRAKES_EMAIL_COVER_BASE64, 'base64');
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
    res.type('text/plain').status(200).send([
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
    ].join('\n'));
});
app.get('/sitemap.xml', (req, res) => {
    const siteOrigin = (process.env.FRONTEND_URL || 'https://afterbrakes.in').trim().replace(/\/$/, '');
    const today = new Date().toISOString().slice(0, 10);
    const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const entries = [
        { loc: `${siteOrigin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
        { loc: `${siteOrigin}/student-pooling`, lastmod: today, changefreq: 'daily', priority: '0.9' },
        { loc: `${siteOrigin}/car-bike-rentals`, lastmod: today, changefreq: 'daily', priority: '0.9' },
        { loc: `${siteOrigin}/auth`, lastmod: today, changefreq: 'weekly', priority: '0.7' },
        { loc: `${siteOrigin}/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
        { loc: `${siteOrigin}/dealer/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
        { loc: `${siteOrigin}/pooling/legal`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    ];
    for (const dealer of dealer_routes_1.memoryDealers.values()) {
        if (dealer.applicationStatus === 'APPROVED') {
            entries.push({
                loc: `${siteOrigin}/shop/${encodeURIComponent(dealer.id)}`,
                lastmod: today,
                changefreq: 'daily',
                priority: '0.8',
            });
        }
    }
    for (const ride of pooling_routes_1.poolingRides.values()) {
        if (ride.status === 'ACTIVE' && ride.availableSeats > 0) {
            entries.push({
                loc: `${siteOrigin}/pooling/ride/${encodeURIComponent(ride.id)}`,
                lastmod: today,
                changefreq: 'daily',
                priority: '0.6',
            });
        }
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        entries
            .map((e) => `  <url>\n` +
            `    <loc>${escapeXml(e.loc)}</loc>\n` +
            `    <lastmod>${e.lastmod}</lastmod>\n` +
            `    <changefreq>${e.changefreq}</changefreq>\n` +
            `    <priority>${e.priority}</priority>\n` +
            `  </url>`)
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
app.use('/api/auth', auth_routes_1.default);
app.use('/api/delivery', delivery_routes_1.default);
app.use('/api/dealer', dealer_routes_1.default);
app.use('/api/dealers', dealer_routes_1.default);
app.use('/api/pooling', pooling_routes_1.default);
app.use('/api/bookings', dealer_routes_1.default);
app.use('/api/admin', admin_routes_1.default);
app.use('/api/documents', documents_routes_1.default);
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
const server = app.listen(PORT, HOST, () => {
    console.log(`[Server] After Brakes API successfully bound to http://${HOST}:${PORT}`);
    // Pre-hydrate marketplace & pooling memory stores at boot so first user taps hit RAM cleanly
    void Promise.allSettled([(0, dealer_routes_1.refreshMarketplace)(), (0, pooling_routes_1.refreshPoolingStore)()]);
});
server.on('error', (err) => {
    console.error('[Server] Fatal server error during listen:', err);
    process.exit(1);
});
