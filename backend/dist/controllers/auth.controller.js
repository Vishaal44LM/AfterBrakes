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
exports.verifyOTP = exports.requestOTP = exports.generateAndSendOTP = exports.getVerifiedEmailForUser = exports.deleteUserFromStore = exports.saveUserToStore = exports.loadUsersFromStore = exports.memoryUsers = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../utils/prisma");
const jwt_1 = require("../utils/jwt");
const email_1 = require("../utils/email");
const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const DATA_DIR = path_1.default.resolve(__dirname, '../../data');
const STORE_FILE = path_1.default.join(DATA_DIR, 'store.json');
// IN-MEMORY & FILE-BACKED USER STORE for testing/fallback
exports.memoryUsers = new Map();
const loadUsersFromStore = () => {
    try {
        if (fs_1.default.existsSync(STORE_FILE)) {
            const raw = fs_1.default.readFileSync(STORE_FILE, 'utf-8');
            const data = JSON.parse(raw);
            if (Array.isArray(data.users)) {
                for (const u of data.users) {
                    if (u.id && u.email) {
                        exports.memoryUsers.set(u.id, u);
                        exports.memoryUsers.set(u.email, u);
                    }
                }
            }
        }
    }
    catch (err) {
        console.warn('Error loading users from store:', err);
    }
};
exports.loadUsersFromStore = loadUsersFromStore;
const saveUserToStore = (id, email, name) => {
    try {
        const userObj = { id, email, name: name || 'User' };
        exports.memoryUsers.set(id, userObj);
        exports.memoryUsers.set(email, userObj);
        exports.memoryUsers.set('fallback_user_id', userObj);
        let data = {};
        if (fs_1.default.existsSync(STORE_FILE)) {
            data = JSON.parse(fs_1.default.readFileSync(STORE_FILE, 'utf-8'));
        }
        if (!Array.isArray(data.users)) {
            data.users = [];
        }
        const idx = data.users.findIndex((u) => u.id === id || u.email === email);
        if (idx >= 0) {
            data.users[idx] = Object.assign(Object.assign({}, data.users[idx]), { id, email, name: name || data.users[idx].name });
        }
        else {
            data.users.push({ id, email, name: name || 'User' });
        }
        if (Array.isArray(data.dealers) && data.dealers.length > 0) {
            data.dealers[0].email = email;
        }
        fs_1.default.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
    }
    catch (err) {
        console.warn('Error saving user to store:', err);
    }
};
exports.saveUserToStore = saveUserToStore;
const deleteUserFromStore = (id, email) => {
    try {
        if (id)
            exports.memoryUsers.delete(id);
        if (email)
            exports.memoryUsers.delete(email);
        exports.memoryUsers.delete('fallback_user_id');
        if (fs_1.default.existsSync(STORE_FILE)) {
            const data = JSON.parse(fs_1.default.readFileSync(STORE_FILE, 'utf-8'));
            if (Array.isArray(data.users)) {
                data.users = data.users.filter((u) => u.id !== id && u.email !== email && u.id !== 'fallback_user_id');
            }
            fs_1.default.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
        }
    }
    catch (err) {
        console.warn('Error deleting user from store:', err);
    }
};
exports.deleteUserFromStore = deleteUserFromStore;
const getVerifiedEmailForUser = (userId) => {
    if (userId && exports.memoryUsers.has(userId)) {
        return exports.memoryUsers.get(userId).email;
    }
    if (exports.memoryUsers.has('fallback_user_id')) {
        return exports.memoryUsers.get('fallback_user_id').email;
    }
    return null;
};
exports.getVerifiedEmailForUser = getVerifiedEmailForUser;
(0, exports.loadUsersFromStore)();
// IN-MEMORY FALLBACK for testing if Postgres is not running.
const memoryOTP = new Map();
const generateAndSendOTP = (email_2, userId_1, ...args_1) => __awaiter(void 0, [email_2, userId_1, ...args_1], void 0, function* (email, userId, ignoreCooldown = false) {
    const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
    const expiresAt = Date.now() + OTP_EXPIRY_MS;
    // Always register in memory store immediately for zero-latency verification
    memoryOTP.set(email, { code, expiresAt });
    try {
        if (!ignoreCooldown) {
            const recentOTP = yield prisma_1.prisma.oTP.findFirst({
                where: { email },
                orderBy: { createdAt: 'desc' }
            });
            if (recentOTP && new Date().getTime() - recentOTP.createdAt.getTime() < OTP_COOLDOWN_MS) {
                throw new Error('COOLDOWN');
            }
        }
        let user = yield prisma_1.prisma.user.findUnique({ where: { email } });
        if (!user) {
            user = yield prisma_1.prisma.user.create({ data: { email, provider: 'email' } });
        }
        yield prisma_1.prisma.oTP.create({
            data: {
                email,
                code,
                expiresAt: new Date(expiresAt),
                userId: user.id
            }
        });
    }
    catch (error) {
        if (error.message === 'COOLDOWN')
            throw error;
        console.warn('[Database] Prisma write failed or timed out. In-memory OTP store is active.', error.message);
    }
    // Dispatch email delivery asynchronously in the background so the HTTP response is instantaneous (<50ms)
    (0, email_1.sendOTP)(email, code).catch((err) => {
        console.error(`[Email Service] Failed to deliver OTP email to ${email}:`, (err === null || err === void 0 ? void 0 : err.message) || err);
    });
    return code;
});
exports.generateAndSendOTP = generateAndSendOTP;
const requestOTP = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ message: 'Email is required' });
            return;
        }
        try {
            const previewUrl = yield (0, exports.generateAndSendOTP)(email);
            res.status(200).json({
                message: 'OTP sent successfully',
                previewUrl
            });
        }
        catch (e) {
            if (e.message === 'COOLDOWN') {
                res.status(429).json({ message: 'Please wait before requesting a new OTP' });
                return;
            }
            throw e;
        }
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
        let isValid = false;
        let userId = 'fallback_user_id';
        try {
            const record = yield prisma_1.prisma.oTP.findFirst({
                where: { email, code: otp },
                orderBy: { createdAt: 'desc' }
            });
            if (record && record.expiresAt >= new Date()) {
                isValid = true;
                yield prisma_1.prisma.oTP.deleteMany({ where: { email } }).catch(() => { });
                const user = yield prisma_1.prisma.user.findUnique({ where: { email } }).catch(() => null);
                if (user)
                    userId = user.id;
            }
        }
        catch (dbError) {
            console.warn('[Database] Prisma query failed in verifyOTP, checking memory fallback', dbError);
        }
        // Fallback to in-memory store if DB did not match
        if (!isValid) {
            const record = memoryOTP.get(email);
            if (record && record.code === otp && record.expiresAt >= Date.now()) {
                isValid = true;
                memoryOTP.delete(email);
            }
        }
        if (!isValid) {
            res.status(400).json({ message: 'Invalid or expired OTP' });
            return;
        }
        (0, exports.saveUserToStore)(userId, email);
        const token = (0, jwt_1.generateToken)(userId, email);
        res.status(200).json({ token, user: { id: userId, email } });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});
exports.verifyOTP = verifyOTP;
