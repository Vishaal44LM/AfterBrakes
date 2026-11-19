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
const express_1 = require("express");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const auth_controller_1 = require("../controllers/auth.controller");
const passport_1 = __importDefault(require("../utils/passport"));
const prisma_1 = require("../utils/prisma");
const dealer_routes_1 = require("./dealer.routes");
const router = (0, express_1.Router)();
function getFrontendUrl(req) {
    var _a;
    // 1. Check OAuth state parameter (exact origin user clicked login from)
    if (((_a = req === null || req === void 0 ? void 0 : req.query) === null || _a === void 0 ? void 0 : _a.state) && typeof req.query.state === 'string') {
        try {
            const u = new URL(req.query.state);
            if (u.hostname.includes('afterbrakes.in') || u.hostname.includes('localhost') || u.hostname.includes('onrender.com')) {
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
                if (u.hostname.includes('afterbrakes.in') || u.hostname.includes('localhost') || u.hostname.includes('onrender.com')) {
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
    var _a;
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id);
        const cleanEmail = (email || '').trim().toLowerCase();
        let name;
        try {
            const dbUser = yield prisma_1.prisma.user.findUnique({ where: { email } }).catch(() => null);
            if (dbUser === null || dbUser === void 0 ? void 0 : dbUser.name)
                name = dbUser.name;
        }
        catch (_b) { }
        if (!name) {
            const memUser = (0, auth_controller_1.getUserProfileForUser)(decoded.id, email);
            if ((memUser === null || memUser === void 0 ? void 0 : memUser.name) && memUser.name !== 'User')
                name = memUser.name;
        }
        const dealerCheck = yield (0, dealer_routes_1.findDealerForUser)(decoded.id, cleanEmail);
        const isDealer = Boolean(dealerCheck.isDealer && dealerCheck.dealer);
        const isPendingReview = Boolean(dealerCheck.isPendingReview);
        const role = isDealer ? 'DEALER' : 'CUSTOMER';
        const isAdmin = cleanEmail === 'afterbrakes@gmail.com';
        return res.json({
            id: decoded.id,
            email,
            name,
            role,
            isDealer,
            isPendingReview,
            isAdmin,
            applicationStatus: ((_a = dealerCheck.dealer) === null || _a === void 0 ? void 0 : _a.applicationStatus) || (isDealer ? 'APPROVED' : null),
            dealer: dealerCheck.dealer || null
        });
    }
    catch (_c) {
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
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        const { name } = req.body;
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id);
        if (name && name.trim()) {
            const cleanName = name.trim();
            (0, auth_controller_1.saveUserToStore)(decoded.id, email, cleanName);
            try {
                yield prisma_1.prisma.user.update({
                    where: { email },
                    data: { name: cleanName }
                }).catch(() => null);
            }
            catch (_a) { }
            return res.json({ success: true, name: cleanName, email });
        }
        return res.status(400).json({ message: 'Name is required' });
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
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        const userId = decoded.id;
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id) || ((_a = (0, auth_controller_1.getUserProfileForUser)(decoded.id)) === null || _a === void 0 ? void 0 : _a.email);
        (0, auth_controller_1.deleteUserFromStore)(userId, email);
        yield (0, dealer_routes_1.purgeDealerAndUserData)(userId, email, true);
        return res.json({ success: true, message: 'User account deleted successfully' });
    }
    catch (err) {
        console.error('Error during account deletion:', err);
        return res.status(401).json({ message: 'Invalid token' });
    }
}));
exports.default = router;
