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
const express_1 = require("express");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const auth_controller_1 = require("../controllers/auth.controller");
const passport_1 = __importStar(require("../utils/passport"));
const prisma_1 = require("../utils/prisma");
const privateDocuments_1 = require("../utils/privateDocuments");
const dealer_routes_1 = require("./dealer.routes");
const pooling_routes_1 = require("./pooling.routes");
const router = (0, express_1.Router)();
function isAllowedRedirectHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return (host === 'afterbrakes.in' ||
        host.endsWith('.afterbrakes.in') ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.onrender.com'));
}
function getFrontendUrl(req) {
    var _a;
    // 1. Check OAuth state parameter (exact origin user clicked login from)
    if (((_a = req === null || req === void 0 ? void 0 : req.query) === null || _a === void 0 ? void 0 : _a.state) && typeof req.query.state === 'string') {
        try {
            const u = new URL(req.query.state);
            if (isAllowedRedirectHost(u.hostname) && (u.protocol === 'https:' || u.protocol === 'http:')) {
                return `${u.protocol}//${u.host}`;
            }
        }
        catch (_b) { }
    }
    // 2. Check origin or referer header
    if (req) {
        const origin = req.get('origin') || req.get('referer');
        if (origin) {
            try {
                const u = new URL(origin);
                if (isAllowedRedirectHost(u.hostname) && (u.protocol === 'https:' || u.protocol === 'http:')) {
                    return `${u.protocol}//${u.host}`;
                }
            }
            catch (_c) { }
        }
    }
    // 3. Always prefer explicit env var first
    const envUrl = process.env.FRONTEND_URL;
    if (envUrl && envUrl.trim()) {
        return envUrl.trim().replace(/\/$/, '');
    }
    // 4. Fallback for production deployments without FRONTEND_URL set
    if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
        return 'https://afterbrakes.in';
    }
    return 'http://localhost:5173';
}
router.post('/send-otp', auth_controller_1.requestOTP);
router.post('/verify-otp', auth_controller_1.verifyOTP);
router.post('/google/exchange', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    var _b;
    const origin = req.get('origin');
    // The CORS middleware validates the origin. The custom header prevents cross-site form posts.
    if (!origin || req.get('X-Requested-With') !== 'XmlHttpRequest') {
        return res.status(403).json({ message: 'Invalid Google sign-in request.' });
    }
    const code = (_a = req.body) === null || _a === void 0 ? void 0 : _a.code;
    if (typeof code !== 'string' || !code || code.length > 4096) {
        return res.status(400).json({ message: 'A Google authorization code is required.' });
    }
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
        return res.status(503).json({ message: 'Google sign-in is unavailable.' });
    }
    try {
        const user = yield (0, passport_1.exchangeGooglePopupCode)(code, origin);
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)().catch(() => { });
        if ((0, pooling_routes_1.isAccountTerminated)(user.email)) {
            return res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
        }
        (0, auth_controller_1.saveUserToStore)(user.id, user.email, (_b = user.name) !== null && _b !== void 0 ? _b : undefined);
        yield (0, auth_controller_1.generateAndSendOTP)(user.email, user.id, true, true);
        return res.json({ email: user.email, name: user.name });
    }
    catch (_c) {
        console.warn('[Google OAuth] Popup code exchange failed');
        return res.status(401).json({ message: 'Google verification failed. Please try again.' });
    }
}));
// Google OAuth routes
router.get('/google', (req, res, next) => {
    var _a;
    let clientOrigin = '';
    const referer = req.get('referer');
    if (referer) {
        try {
            const u = new URL(referer);
            clientOrigin = `${u.protocol}//${u.host}`;
        }
        catch (_b) { }
    }
    const state = clientOrigin || ((_a = req.query) === null || _a === void 0 ? void 0 : _a.from) || '';
    passport_1.default.authenticate('google', {
        scope: ['profile', 'email'],
        session: false,
        prompt: 'select_account',
        state: state || undefined,
    })(req, res, next);
});
router.get('/google/callback', (req, res, next) => {
    const frontendUrl = getFrontendUrl(req);
    passport_1.default.authenticate('google', {
        session: false,
        failureRedirect: `${frontendUrl}/auth?error=GoogleLoginFailed`,
    })(req, res, next);
}, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const frontendUrl = getFrontendUrl(req);
    const user = req.user;
    if (!user) {
        console.error('[Google OAuth] No user object after authentication');
        return res.redirect(`${frontendUrl}/auth?error=UserNotFound`);
    }
    try {
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)().catch(() => { });
        if ((0, pooling_routes_1.isAccountTerminated)(user.email)) {
            return res.redirect(`${frontendUrl}/auth?error=AccountTerminated`);
        }
        // Save user to store for fallback lookups
        (0, auth_controller_1.saveUserToStore)(user.id, user.email, user.name);
        // Instantly generate 6-digit OTP code and dispatch email asynchronously
        yield (0, auth_controller_1.generateAndSendOTP)(user.email, user.id, true, true);
        console.log(`[Google OAuth] User authenticated: ${user.email}, OTP registered, redirecting to Confirm It's You page`);
        const nameParam = user.name ? `&name=${encodeURIComponent(user.name)}` : '';
        return res.redirect(`${frontendUrl}/auth?google_otp=true&email=${encodeURIComponent(user.email)}${nameParam}`);
    }
    catch (err) {
        console.error('[Google OAuth] Error processing callback:', (err === null || err === void 0 ? void 0 : err.message) || err);
        return res.redirect(`${frontendUrl}/auth?error=TokenGenerationFailed`);
    }
}));
// Authenticated user profile endpoint
router.get('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id);
        const cleanEmail = (email || '').trim().toLowerCase();
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)().catch(() => { });
        if ((0, pooling_routes_1.isAccountTerminated)(cleanEmail)) {
            return res.status(403).json({ message: 'This account has been terminated.' });
        }
        let name;
        let phone;
        try {
            const dbUser = cleanEmail ? yield prisma_1.prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null) : null;
            if (dbUser === null || dbUser === void 0 ? void 0 : dbUser.name)
                name = dbUser.name;
        }
        catch (_c) { }
        const memUser = (0, auth_controller_1.getUserProfileForUser)(decoded.id, cleanEmail);
        if (!name && (memUser === null || memUser === void 0 ? void 0 : memUser.name) && memUser.name !== 'User') {
            name = memUser.name;
        }
        if (memUser === null || memUser === void 0 ? void 0 : memUser.phone) {
            phone = memUser.phone;
        }
        if (!phone) {
            const resolvedPhone = yield (0, pooling_routes_1.resolveUserPhone)(decoded.id, cleanEmail);
            if (resolvedPhone)
                phone = resolvedPhone;
        }
        const dealerCheck = yield (0, dealer_routes_1.findDealerForUser)(decoded.id, cleanEmail);
        const isDealer = Boolean(dealerCheck.isDealer && dealerCheck.dealer);
        const isPendingReview = Boolean(dealerCheck.isPendingReview);
        const hasPoolingProfile = yield (0, pooling_routes_1.hasVerifiedPoolingProfileForUser)(decoded.id, cleanEmail);
        const role = isDealer ? 'DEALER' : 'CUSTOMER';
        const isAdmin = cleanEmail === 'afterbrakes@gmail.com';
        if (!phone && ((_a = dealerCheck.dealer) === null || _a === void 0 ? void 0 : _a.phone)) {
            phone = dealerCheck.dealer.phone;
        }
        const studentDetails = (0, pooling_routes_1.resolveUserStudentDetails)(decoded.id, cleanEmail);
        const resolvedUniversityEmail = studentDetails.universityEmail ||
            (memUser === null || memUser === void 0 ? void 0 : memUser.universityEmail) ||
            (0, pooling_routes_1.resolveUserUniversityEmail)(decoded.id, cleanEmail) ||
            '';
        return res.json({
            id: decoded.id,
            email,
            name,
            phone: phone || '',
            universityEmail: resolvedUniversityEmail,
            collegeName: studentDetails.collegeName || '',
            collegeIdFrontUrl: studentDetails.collegeIdFrontUrl || '',
            collegeIdBackUrl: studentDetails.collegeIdBackUrl || '',
            role,
            isDealer,
            isPendingReview,
            hasPoolingProfile,
            isAdmin,
            applicationStatus: ((_b = dealerCheck.dealer) === null || _b === void 0 ? void 0 : _b.applicationStatus) || (isDealer ? 'APPROVED' : null),
            dealer: dealerCheck.dealer || null
        });
    }
    catch (_d) {
        return res.status(401).json({ message: 'Invalid token' });
    }
}));
// Update authenticated user profile (name, phone)
router.put('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        const { name, phone, universityEmail } = req.body || {};
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id);
        const cleanEmail = String(email || '').trim().toLowerCase();
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)();
        if (cleanEmail && (0, pooling_routes_1.isAccountTerminated)(cleanEmail)) {
            return res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
        }
        const BLOCKED_PERSONAL_EMAIL_DOMAINS = new Set([
            'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'yahoo.co.uk',
            'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.in', 'hotmail.com', 'hotmail.in',
            'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
            'protonmail.com', 'proton.me', 'pm.me', 'rediffmail.com', 'zoho.com', 'zohomail.com', 'zohomail.in',
            'gmx.com', 'yandex.com', 'mail.com', 'inbox.com', 'tutanota.com', 'tuta.com', 'fastmail.com',
        ]);
        const cleanName = typeof name === 'string' && name.trim() ? name.trim() : undefined;
        const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : undefined;
        let cleanUniversityEmail;
        if (typeof universityEmail === 'string' && universityEmail.trim()) {
            const normalizedUni = universityEmail.trim().toLowerCase();
            const domain = normalizedUni.split('@')[1] || '';
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUni) || !domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain)) {
                return res.status(400).json({ message: 'Enter university mail id.' });
            }
            cleanUniversityEmail = normalizedUni;
        }
        if (!cleanName && !cleanPhone && !cleanUniversityEmail) {
            return res.status(400).json({ message: 'Name, phone, or university email is required' });
        }
        const existingMem = (0, auth_controller_1.getUserProfileForUser)(decoded.id, cleanEmail || email);
        (0, auth_controller_1.saveUserToStore)(decoded.id, cleanEmail || email, cleanName || (existingMem === null || existingMem === void 0 ? void 0 : existingMem.name), cleanPhone, cleanUniversityEmail);
        try {
            if (cleanName && cleanEmail) {
                yield prisma_1.prisma.user.update({
                    where: { email: cleanEmail },
                    data: { name: cleanName },
                }).catch(() => null);
            }
        }
        catch (_a) { }
        if (cleanPhone || cleanUniversityEmail) {
            yield (0, pooling_routes_1.refreshPoolingStore)();
        }
        if (cleanPhone) {
            yield (0, pooling_routes_1.syncUserPhoneAcrossPooling)(decoded.id, cleanEmail, cleanPhone);
        }
        if (cleanUniversityEmail) {
            (0, pooling_routes_1.syncUserUniversityEmail)(decoded.id, cleanEmail, cleanUniversityEmail);
        }
        return res.json({
            success: true,
            name: cleanName || (existingMem === null || existingMem === void 0 ? void 0 : existingMem.name),
            phone: cleanPhone || (existingMem === null || existingMem === void 0 ? void 0 : existingMem.phone) || '',
            universityEmail: cleanUniversityEmail || (existingMem === null || existingMem === void 0 ? void 0 : existingMem.universityEmail) || (0, pooling_routes_1.resolveUserUniversityEmail)(decoded.id, cleanEmail) || '',
            email: cleanEmail || email,
        });
    }
    catch (_b) {
        return res.status(401).json({ message: 'Invalid token' });
    }
}));
// Delete user account endpoint
router.delete('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    let decoded;
    try {
        decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
    }
    catch (_b) {
        return res.status(401).json({ message: 'Invalid token' });
    }
    try {
        const userId = decoded.id;
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id) || ((_a = (0, auth_controller_1.getUserProfileForUser)(decoded.id)) === null || _a === void 0 ? void 0 : _a.email);
        const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
        if (cleanEmail) {
            yield prisma_1.prisma.user.deleteMany({ where: { email: cleanEmail } }).catch(() => null);
            yield (0, dealer_routes_1.clearCustomerWishlist)(cleanEmail);
            yield (0, privateDocuments_1.deletePrivateDocumentsFor)(cleanEmail);
        }
        yield (0, dealer_routes_1.purgeDealerAndUserData)(userId, cleanEmail, true);
        yield (0, pooling_routes_1.purgePoolingUser)(userId, cleanEmail);
        (0, auth_controller_1.deleteUserFromStore)(userId, cleanEmail);
        return res.json({ success: true, message: 'Account deleted successfully' });
    }
    catch (_c) {
        return res.status(500).json({ message: 'Failed to delete account' });
    }
}));
exports.default = router;
