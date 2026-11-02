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
const router = (0, express_1.Router)();
function getFrontendUrl() {
    // Always prefer explicit env var first
    const envUrl = process.env.FRONTEND_URL;
    if (envUrl && envUrl.trim()) {
        return envUrl.trim().replace(/\/$/, '');
    }
    // Fallback for production deployments without FRONTEND_URL set
    if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
        return 'https://afterbrakes.in';
    }
    return 'http://localhost:5173';
}
router.post('/send-otp', auth_controller_1.requestOTP);
router.post('/verify-otp', auth_controller_1.verifyOTP);
// Google OAuth routes
router.get('/google', passport_1.default.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
    prompt: 'select_account',
}));
router.get('/google/callback', (req, res, next) => {
    const frontendUrl = getFrontendUrl();
    passport_1.default.authenticate('google', {
        session: false,
        failureRedirect: `${frontendUrl}/auth?error=GoogleLoginFailed`,
    })(req, res, next);
}, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const frontendUrl = getFrontendUrl();
    const user = req.user;
    if (!user) {
        console.error('[Google OAuth] No user object after authentication');
        return res.redirect(`${frontendUrl}/auth?error=UserNotFound`);
    }
    try {
        // Save user to store for fallback lookups
        (0, auth_controller_1.saveUserToStore)(user.id, user.email, user.name);
        // Generate and send 6-digit OTP code to user's email
        yield (0, auth_controller_1.generateAndSendOTP)(user.email, user.id, true);
        console.log(`[Google OAuth] User authenticated: ${user.email}, OTP generated and sent, redirecting to OTP step`);
        // Redirect to frontend auth page with email and google_otp=true
        return res.redirect(`${frontendUrl}/auth?google_otp=true&email=${encodeURIComponent(user.email)}`);
    }
    catch (err) {
        console.error('[Google OAuth] Error sending OTP:', (err === null || err === void 0 ? void 0 : err.message) || err);
        return res.redirect(`${frontendUrl}/auth?error=TokenGenerationFailed`);
    }
}));
// Authenticated user profile endpoint
router.get('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        const email = decoded.email || (0, auth_controller_1.getVerifiedEmailForUser)(decoded.id);
        return res.json({ id: decoded.id, email });
    }
    catch (_a) {
        return res.status(401).json({ message: 'Invalid token' });
    }
}));
// Delete user account endpoint
router.delete('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        const userId = decoded.id;
        const email = decoded.email;
        (0, auth_controller_1.deleteUserFromStore)(userId, email);
        return res.json({ success: true, message: 'User account deleted successfully' });
    }
    catch (_a) {
        return res.status(401).json({ message: 'Invalid token' });
    }
}));
exports.default = router;
