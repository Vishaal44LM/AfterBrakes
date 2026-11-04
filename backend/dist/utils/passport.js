"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const passport_1 = __importDefault(require("passport"));
const passport_google_oauth20_1 = require("passport-google-oauth20");
const prisma_1 = require("./prisma");
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'mock_client_id';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'mock_client_secret';
function getBackendUrl() {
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
passport_1.default.use(new passport_google_oauth20_1.Strategy({
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: `${getBackendUrl()}/api/auth/google/callback`,
}, (accessToken, refreshToken, profile, done) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    try {
        const email = (_b = (_a = profile.emails) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.value;
        if (!email) {
            return done(new Error('No email found from Google profile'));
        }
        const name = profile.displayName || ((_c = profile.name) === null || _c === void 0 ? void 0 : _c.givenName) || undefined;
        const picture = ((_e = (_d = profile.photos) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.value) || undefined;
        let user;
        try {
            const upsertPromise = prisma_1.prisma.user.upsert({
                where: { email },
                update: Object.assign(Object.assign(Object.assign({}, (name ? { name } : {})), (picture ? { picture } : {})), { provider: 'google' }),
                create: {
                    email,
                    name,
                    picture,
                    provider: 'google',
                },
            });
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB_TIMEOUT')), 2000));
            user = yield Promise.race([upsertPromise, timeoutPromise]);
        }
        catch (dbError) {
            console.warn('[Database] Prisma upsert timed out or failed in Google strategy. Using safe user profile.', dbError === null || dbError === void 0 ? void 0 : dbError.message);
            // Fallback: return a synthetic user object with unique deterministic ID so auth proceeds with zero delay
            user = { id: `google_${Buffer.from(email).toString('hex').slice(0, 16)}`, email, name, picture, provider: 'google' };
        }
        return done(null, user);
    }
    catch (error) {
        console.error('[Google OAuth] Strategy error:', error);
        return done(error);
    }
})));
exports.default = passport_1.default;
