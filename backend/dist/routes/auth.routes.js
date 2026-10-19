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
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
router.post('/send-otp', auth_controller_1.requestOTP);
router.post('/verify-otp', auth_controller_1.verifyOTP);
// Google OAuth routes
router.get('/google', passport_1.default.authenticate('google', { scope: ['profile', 'email'], session: false, prompt: 'select_account' }));
router.get('/google/callback', passport_1.default.authenticate('google', { session: false, failureRedirect: `${FRONTEND_URL}/auth?error=GoogleLoginFailed` }), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const user = req.user;
    if (!user) {
        return res.redirect(`${FRONTEND_URL}/auth?error=UserNotFound`);
    }
    try {
        (0, auth_controller_1.generateAndSendOTP)(user.email, user.id, true).catch(console.error);
        res.redirect(`${FRONTEND_URL}/auth?google_otp=true&email=${encodeURIComponent(user.email)}`);
    }
    catch (err) {
        res.redirect(`${FRONTEND_URL}/auth?error=FailedToSendGoogleOTP`);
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
