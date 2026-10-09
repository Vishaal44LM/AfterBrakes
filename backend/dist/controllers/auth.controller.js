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
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyOTP = exports.requestOTP = void 0;
const prisma_1 = require("../utils/prisma");
const jwt_1 = require("../utils/jwt");
const email_1 = require("../utils/email");
const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const requestOTP = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ message: 'Email is required' });
            return;
        }
        // Check if there is an active OTP for this email
        const recentOTP = yield prisma_1.prisma.oTP.findFirst({
            where: { email },
            orderBy: { createdAt: 'desc' }
        });
        if (recentOTP && new Date().getTime() - recentOTP.createdAt.getTime() < OTP_COOLDOWN_MS) {
            res.status(429).json({ message: 'Please wait before requesting a new OTP' });
            return;
        }
        const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
        // Create user if not exists
        let user = yield prisma_1.prisma.user.findUnique({ where: { email } });
        if (!user) {
            user = yield prisma_1.prisma.user.create({ data: { email, provider: 'email' } });
        }
        yield prisma_1.prisma.oTP.create({
            data: {
                email,
                code, // In production, consider hashing this
                expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
                userId: user.id
            }
        });
        yield (0, email_1.sendOTP)(email, code);
        res.status(200).json({ message: 'OTP sent successfully' });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});
exports.requestOTP = requestOTP;
const verifyOTP = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email, otp } = req.body;
        if (!email || !otp) {
            res.status(400).json({ message: 'Email and OTP are required' });
            return;
        }
        const record = yield prisma_1.prisma.oTP.findFirst({
            where: { email, code: otp },
            orderBy: { createdAt: 'desc' }
        });
        if (!record) {
            res.status(400).json({ message: 'Invalid OTP' });
            return;
        }
        if (record.expiresAt < new Date()) {
            res.status(400).json({ message: 'OTP has expired' });
            return;
        }
        // OTP is valid
        // Delete OTPs for this user
        yield prisma_1.prisma.oTP.deleteMany({ where: { email } });
        const user = yield prisma_1.prisma.user.findUnique({ where: { email } });
        if (!user) {
            res.status(400).json({ message: 'User not found' });
            return;
        }
        const token = (0, jwt_1.generateToken)(user.id);
        res.status(200).json({ token, user });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});
exports.verifyOTP = verifyOTP;
