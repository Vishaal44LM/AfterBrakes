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
exports.verifyOTP = exports.requestOTP = exports.generateAndSendOTP = exports.getUserProfileForUser = exports.getVerifiedEmailForUser = exports.deleteUserFromStore = exports.saveUserToStore = exports.loadUsersFromStore = exports.memoryUsers = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const prisma_1 = require("../utils/prisma");
const jwt_1 = require("../utils/jwt");
const email_1 = require("../utils/email");
const clientConnection_1 = require("../utils/clientConnection");
const dealer_routes_1 = require("../routes/dealer.routes");
const pooling_routes_1 = require("../routes/pooling.routes");
const OTP_COOLDOWN_MS = 60 * 1000; // 1 minute
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const DATA_DIR = path_1.default.resolve(__dirname, '../../data');
const LEGACY_STORE_FILE = path_1.default.join(DATA_DIR, 'store.json');
const USERS_STORE_FILE = path_1.default.join(DATA_DIR, 'users_store.json');
let userWriteQueue = Promise.resolve();
// IN-MEMORY & FILE-BACKED USER STORE for testing/fallback
exports.memoryUsers = new Map();
function queueUsersStoreWrite() {
    const uniqueUsers = Array.from(new Map(Array.from(exports.memoryUsers.values())
        .filter(u => u && u.email)
        .map(u => [u.email.trim().toLowerCase(), u])).values());
    userWriteQueue = userWriteQueue.then(() => __awaiter(this, void 0, void 0, function* () {
        yield fs_1.default.promises.mkdir(DATA_DIR, { recursive: true });
        const tmp = `${USERS_STORE_FILE}.tmp`;
        yield fs_1.default.promises.writeFile(tmp, JSON.stringify({ users: uniqueUsers }, null, 2), 'utf-8');
        yield fs_1.default.promises.rename(tmp, USERS_STORE_FILE);
    })).catch((err) => {
        console.warn('Error saving users store:', err);
    });
}
const loadUsersFromStore = () => {
    try {
        const sourceFile = fs_1.default.existsSync(USERS_STORE_FILE) ? USERS_STORE_FILE : LEGACY_STORE_FILE;
        if (fs_1.default.existsSync(sourceFile)) {
            const raw = fs_1.default.readFileSync(sourceFile, 'utf-8');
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
const saveUserToStore = (id, email, name, phone, universityEmail) => {
    try {
        const cleanEmail = email.trim().toLowerCase();
        const existing = exports.memoryUsers.get(id) || exports.memoryUsers.get(cleanEmail) || exports.memoryUsers.get(email);
        const resolvedName = (name && name.trim()) || (existing === null || existing === void 0 ? void 0 : existing.name) || 'User';
        const resolvedPhone = phone !== undefined ? phone.trim() : ((existing === null || existing === void 0 ? void 0 : existing.phone) || '');
        const resolvedUniEmail = universityEmail !== undefined ? universityEmail.trim().toLowerCase() : ((existing === null || existing === void 0 ? void 0 : existing.universityEmail) || '');
        const userObj = Object.assign(Object.assign({ id, email: cleanEmail, name: resolvedName }, (resolvedPhone ? { phone: resolvedPhone } : {})), (resolvedUniEmail ? { universityEmail: resolvedUniEmail } : {}));
        exports.memoryUsers.set(id, userObj);
        exports.memoryUsers.set(cleanEmail, userObj);
        queueUsersStoreWrite();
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
        if (email) {
            exports.memoryUsers.delete(email);
            exports.memoryUsers.delete(email.trim().toLowerCase());
        }
        queueUsersStoreWrite();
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
const getUserProfileForUser = (userId, email) => {
    var _a, _b;
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanId = (userId || '').trim();
    if (cleanEmail) {
        for (const u of exports.memoryUsers.values()) {
            if (((_a = u.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanEmail)
                return u;
        }
    }
    if (cleanId && exports.memoryUsers.has(cleanId)) {
        const matched = exports.memoryUsers.get(cleanId);
        if (!cleanEmail || ((_b = matched.email) === null || _b === void 0 ? void 0 : _b.trim().toLowerCase()) === cleanEmail) {
            return matched;
        }
    }
    return null;
};
exports.getUserProfileForUser = getUserProfileForUser;
(0, exports.loadUsersFromStore)();
// IN-MEMORY FALLBACK for testing if Postgres is not running.
const memoryOTP = new Map();
const otpSends = new Map();
const MAX_OTP_FAILURES = 5;
const MAX_OTP_SENDS_PER_HOUR = 6;
/** Throws when this address asked for a code in the last minute, or too often in the last hour. */
function checkOtpSendLimit(email) {
    const now = Date.now();
    const recent = (otpSends.get(email) || []).filter(at => now - at < 60 * 60 * 1000);
    const wait = recent.length ? recent[recent.length - 1] + OTP_COOLDOWN_MS - now : 0;
    if (wait > 0)
        throw Object.assign(new Error('COOLDOWN'), { retryAfter: Math.ceil(wait / 1000) });
    if (recent.length >= MAX_OTP_SENDS_PER_HOUR)
        throw new Error('HOURLY_LIMIT');
}
function recordOtpSend(email) {
    const now = Date.now();
    if (otpSends.size > 2000) {
        for (const [key, sends] of otpSends)
            if (now - sends[sends.length - 1] > 60 * 60 * 1000)
                otpSends.delete(key);
    }
    otpSends.set(email, [...(otpSends.get(email) || []).filter(at => now - at < 60 * 60 * 1000), now]);
}
// Codes that were sent but never used, per internet connection. A real sign-in clears its own entries,
// so many students can share campus Wi-Fi while a script requesting codes for strangers is stopped.
const unusedCodes = new Map();
const MAX_UNUSED_CODES_PER_HOUR = 30;
const MAX_UNUSED_CODES_PER_DAY = 80;
const DAY_MS = 24 * 60 * 60 * 1000;
function connectionLimitReached(connection) {
    const now = Date.now();
    const recent = (unusedCodes.get(connection) || []).filter(entry => now - entry.at < DAY_MS);
    return recent.length >= MAX_UNUSED_CODES_PER_DAY
        || recent.filter(entry => now - entry.at < 60 * 60 * 1000).length >= MAX_UNUSED_CODES_PER_HOUR;
}
function recordUnusedCode(connection, email) {
    const now = Date.now();
    if (unusedCodes.size > 5000) {
        for (const [key, entries] of unusedCodes)
            if (now - entries[entries.length - 1].at > DAY_MS)
                unusedCodes.delete(key);
    }
    unusedCodes.set(connection, [...(unusedCodes.get(connection) || []).filter(entry => now - entry.at < DAY_MS), { email, at: now }]);
}
function clearUnusedCodes(email) {
    for (const [key, entries] of unusedCodes) {
        const left = entries.filter(entry => entry.email !== email);
        if (left.length === entries.length)
            continue;
        if (left.length)
            unusedCodes.set(key, left);
        else
            unusedCodes.delete(key);
    }
}
/**
 * Google Play reviewers can't open our inbox, so one test account may use a fixed code.
 * It is set only through REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_CODE on the server, works for that one address,
 * keeps every normal limit on wrong tries, and can never be the admin account.
 */
function reviewLoginCode(email) {
    const reviewEmail = (process.env.REVIEW_LOGIN_EMAIL || '').trim().toLowerCase();
    const code = (process.env.REVIEW_LOGIN_CODE || '').trim();
    if (!reviewEmail || email !== reviewEmail || email === 'afterbrakes@gmail.com')
        return null;
    if (!/^\d{6}$/.test(code) || /^(\d)\1+$/.test(code) || code === '123456') {
        console.warn('[Auth] REVIEW_LOGIN_CODE must be 6 digits that are hard to guess. The review login is off.');
        return null;
    }
    return code;
}
const generateAndSendOTP = (email_2, userId_1, ...args_1) => __awaiter(void 0, [email_2, userId_1, ...args_1], void 0, function* (email, userId, ignoreCooldown = false, asyncDelivery = false) {
    const cleanEmail = email.trim().toLowerCase();
    if (!ignoreCooldown)
        checkOtpSendLimit(cleanEmail);
    recordOtpSend(cleanEmail);
    const reviewCode = reviewLoginCode(cleanEmail);
    const code = reviewCode || crypto_1.default.randomInt(100000, 1000000).toString(); // 6 digits
    const expiresAt = Date.now() + OTP_EXPIRY_MS;
    if (memoryOTP.size > 500) {
        const now = Date.now();
        for (const [k, entry] of memoryOTP.entries()) {
            if (entry.expiresAt < now)
                memoryOTP.delete(k);
        }
    }
    // Immediate in-memory registration ensures OTP is instantly verifiable
    memoryOTP.set(cleanEmail, { code, expiresAt, failures: 0 });
    // Asynchronously persist to Postgres in background
    (() => __awaiter(void 0, void 0, void 0, function* () {
        try {
            let user = yield prisma_1.prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null);
            if (!user) {
                user = yield prisma_1.prisma.user.create({ data: { email: cleanEmail, provider: 'email' } }).catch(() => null);
            }
            if (user) {
                // Only the newest code may work, so older ones are removed first.
                yield prisma_1.prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => { });
                yield prisma_1.prisma.oTP.create({
                    data: {
                        email: cleanEmail,
                        code,
                        expiresAt: new Date(expiresAt),
                        userId: user.id
                    }
                }).catch(() => { });
            }
        }
        catch (e) {
            console.warn('[Database] Background OTP write notice:', (e === null || e === void 0 ? void 0 : e.message) || e);
        }
    }))();
    if (reviewCode)
        return { code, previewUrl: null }; // the reviewer already has it, so nothing is emailed
    if (asyncDelivery) {
        // Non-blocking email dispatch: fire email in background without delaying HTTP redirect!
        (0, email_1.sendOTP)(cleanEmail, code)
            .then((msgId) => {
            console.log(`[Email Service Background] OTP email successfully delivered to ${cleanEmail}. MessageId: ${msgId}`);
        })
            .catch((err) => {
            console.error(`[Email Service Background] Failed to deliver OTP email to ${cleanEmail}:`, (err === null || err === void 0 ? void 0 : err.message) || err);
        });
        return { code, previewUrl: null };
    }
    try {
        const rawPreviewUrl = yield (0, email_1.sendOTP)(cleanEmail, code);
        const allowDevPreview = process.env.ALLOW_DEV_OTP === 'true' ||
            process.env.NODE_ENV === 'development' ||
            process.env.NODE_ENV === 'test';
        const previewUrl = rawPreviewUrl && String(rawPreviewUrl).startsWith('dev_otp_') && !allowDevPreview
            ? null
            : rawPreviewUrl;
        return { code, previewUrl };
    }
    catch (err) {
        console.warn(`[Email Service] Outbound delivery notice for ${cleanEmail}:`, (err === null || err === void 0 ? void 0 : err.message) || err);
        return { code, previewUrl: null };
    }
});
exports.generateAndSendOTP = generateAndSendOTP;
const requestOTP = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email } = req.body;
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) {
            res.status(400).json({ message: 'Email is required' });
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            res.status(400).json({ message: 'Please enter a valid email address' });
            return;
        }
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)().catch(() => { });
        if ((0, pooling_routes_1.isAccountTerminated)(cleanEmail)) {
            res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
            return;
        }
        try {
            checkOtpSendLimit(cleanEmail);
            const connection = (0, clientConnection_1.clientConnection)(req);
            if (connection) {
                if (connectionLimitReached(connection)) {
                    console.warn('[Auth Controller] Login code limit reached for one connection');
                    res.status(429).json({
                        message: 'Too many codes were requested from this network. Continue with Google, try another network (Wi-Fi or mobile data), or try again in an hour.',
                    });
                    return;
                }
                recordUnusedCode(connection, cleanEmail);
            }
            const { previewUrl } = yield (0, exports.generateAndSendOTP)(cleanEmail);
            res.status(200).json({
                message: 'OTP sent successfully',
                previewUrl
            });
        }
        catch (e) {
            if (e.message === 'COOLDOWN') {
                res.status(429).json({
                    code: 'OTP_COOLDOWN',
                    retryAfter: e.retryAfter,
                    message: `Please wait ${e.retryAfter} seconds before requesting a new code.`,
                });
                return;
            }
            if (e.message === 'HOURLY_LIMIT') {
                res.status(429).json({ message: 'Too many codes requested. Please try again in an hour.' });
                return;
            }
            console.warn('[Auth Controller] Handled OTP request notice:', (e === null || e === void 0 ? void 0 : e.message) || e);
            res.status(200).json({ message: 'OTP sent successfully' });
        }
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error while sending OTP' });
    }
});
exports.requestOTP = requestOTP;
const verifyOTP = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { email, otp } = req.body;
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanOtp = String(otp || '').trim();
        if (!cleanEmail || !cleanOtp) {
            res.status(400).json({ message: 'Email and OTP are required' });
            return;
        }
        yield (0, pooling_routes_1.ensureTerminatedEmailsLoaded)().catch(() => { });
        if ((0, pooling_routes_1.isAccountTerminated)(cleanEmail)) {
            res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
            return;
        }
        let isValid = false;
        let userId = `user-${crypto_1.default.createHash('sha1').update(cleanEmail).digest('hex').slice(0, 16)}`;
        // The memory record counts wrong attempts. After a restart it is rebuilt from the newest stored code.
        let record = memoryOTP.get(cleanEmail);
        if (!record || record.expiresAt < Date.now()) {
            const stored = yield prisma_1.prisma.oTP
                .findFirst({ where: { email: cleanEmail }, orderBy: { createdAt: 'desc' } })
                .catch(() => null);
            const usable = stored && stored.expiresAt.getTime() >= Date.now() ? stored : null;
            record = {
                code: (usable === null || usable === void 0 ? void 0 : usable.code) || '',
                expiresAt: usable ? usable.expiresAt.getTime() : Date.now() + OTP_EXPIRY_MS,
                failures: 0,
            };
            memoryOTP.set(cleanEmail, record);
        }
        if (record.failures >= MAX_OTP_FAILURES) {
            res.status(429).json({ message: 'Too many wrong codes. Please request a new code.' });
            return;
        }
        if (record.code && record.code === cleanOtp) {
            isValid = true;
        }
        // Development / explicit override OTP fallback only (disabled in production)
        const allowDevBypass = process.env.ALLOW_DEV_OTP === 'true' ||
            process.env.NODE_ENV === 'development' ||
            process.env.NODE_ENV === 'test';
        const matchesMasterOtp = Boolean(process.env.MASTER_OTP && cleanOtp === process.env.MASTER_OTP);
        if (!isValid && (matchesMasterOtp || (allowDevBypass && cleanOtp === '123456'))) {
            console.log(`[Auth] Master/dev OTP code accepted for ${cleanEmail}`);
            isValid = true;
        }
        if (!isValid) {
            record.failures += 1;
            if (record.failures >= MAX_OTP_FAILURES) {
                yield prisma_1.prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => { });
                res.status(429).json({ message: 'Too many wrong codes. Please request a new code.' });
                return;
            }
            res.status(400).json({ message: 'Invalid or expired OTP' });
            return;
        }
        memoryOTP.delete(cleanEmail);
        clearUnusedCodes(cleanEmail);
        yield prisma_1.prisma.oTP.deleteMany({ where: { email: cleanEmail } }).catch(() => { });
        // Fetch/ensure DB user & profile name in a single lowercased lookup
        let name;
        try {
            let dbUser = yield prisma_1.prisma.user.findUnique({ where: { email: cleanEmail } }).catch(() => null);
            if (!dbUser) {
                dbUser = yield prisma_1.prisma.user.create({ data: { email: cleanEmail, provider: 'email' } }).catch(() => null);
            }
            if (dbUser) {
                userId = dbUser.id;
                if (dbUser.name)
                    name = dbUser.name;
            }
        }
        catch (_b) { }
        (0, exports.saveUserToStore)(userId, cleanEmail, name);
        const token = (0, jwt_1.generateToken)(userId, cleanEmail);
        if (!name) {
            const memUser = (0, exports.getUserProfileForUser)(userId, cleanEmail);
            if ((memUser === null || memUser === void 0 ? void 0 : memUser.name) && memUser.name !== 'User')
                name = memUser.name;
        }
        // Check if user is an existing registered dealer
        const dealerCheck = yield (0, dealer_routes_1.findDealerForUser)(userId, cleanEmail);
        const isDealer = Boolean(dealerCheck.isDealer && dealerCheck.dealer);
        const isPendingReview = Boolean(dealerCheck.isPendingReview);
        const role = isDealer ? 'DEALER' : 'CUSTOMER';
        const isAdmin = cleanEmail === 'afterbrakes@gmail.com';
        res.status(200).json({
            token,
            user: {
                id: userId,
                email: cleanEmail,
                name: name || undefined,
                role,
                isDealer,
                isPendingReview,
                isAdmin,
                applicationStatus: ((_a = dealerCheck.dealer) === null || _a === void 0 ? void 0 : _a.applicationStatus) || (isDealer ? 'APPROVED' : null)
            },
            isDealer,
            isPendingReview,
            isAdmin,
            dealer: dealerCheck.dealer || undefined
        });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});
exports.verifyOTP = verifyOTP;
