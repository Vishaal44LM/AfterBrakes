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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.poolingRides = void 0;
exports.refreshPoolingStore = refreshPoolingStore;
exports.hasVerifiedPoolingProfileForUser = hasVerifiedPoolingProfileForUser;
exports.resolveUserPhone = resolveUserPhone;
exports.resolveUserUniversityEmail = resolveUserUniversityEmail;
exports.syncUserUniversityEmail = syncUserUniversityEmail;
exports.resolveUserStudentDetails = resolveUserStudentDetails;
exports.syncUserStudentDetails = syncUserStudentDetails;
exports.syncUserPhoneAcrossPooling = syncUserPhoneAcrossPooling;
exports.getAdminPoolingReports = getAdminPoolingReports;
exports.resolvePoolingReport = resolvePoolingReport;
exports.isAccountTerminated = isAccountTerminated;
exports.ensureTerminatedEmailsLoaded = ensureTerminatedEmailsLoaded;
exports.getAdminPoolingMembers = getAdminPoolingMembers;
exports.getAdminPoolingHailers = getAdminPoolingHailers;
exports.terminatePoolingAccountByEmail = terminatePoolingAccountByEmail;
exports.purgePoolingUser = purgePoolingUser;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const node_crypto_1 = require("node:crypto");
const dealer_routes_1 = require("./dealer.routes");
const prisma_1 = require("../utils/prisma");
const auth_controller_1 = require("../controllers/auth.controller");
const hostRoleGuard_1 = require("../utils/hostRoleGuard");
const email_1 = require("../utils/email");
const push_1 = require("../utils/push");
const poolingFare_1 = require("../utils/poolingFare");
const liveFuelPrices_1 = require("../utils/liveFuelPrices");
const marketplaceRecords_1 = require("../utils/marketplaceRecords");
const router = (0, express_1.Router)();
const POOLING_CANCEL_WINDOW_MS = 60 * 60 * 1000; // 1 hour from booking creation
const REPORT_REASONS = {
    harassment: 'Harassment or rude messages',
    unsafe: 'Unsafe behaviour',
    fake: 'Fake profile or wrong details',
    money: 'Asking for extra money',
    other: 'Something else',
};
const poolingProfiles = new Map();
exports.poolingRides = new Map();
const poolingBookings = new Map();
const poolingChats = new Map();
const poolingAlerts = new Map();
const poolingBlocks = new Map();
const poolingReports = new Map();
const terminatedEmails = new Set();
const accountPhones = new Map();
const accountUniversityEmails = new Map();
const accountStudentProfiles = new Map();
const DATA_FILE = path_1.default.join(__dirname, '../../pooling_store.json');
const BLOCKED_PERSONAL_EMAIL_DOMAINS = new Set([
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.co.in',
    'yahoo.in',
    'yahoo.co.uk',
    'ymail.com',
    'rocketmail.com',
    'outlook.com',
    'outlook.in',
    'hotmail.com',
    'hotmail.in',
    'live.com',
    'msn.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'aol.com',
    'protonmail.com',
    'proton.me',
    'pm.me',
    'rediffmail.com',
    'zoho.com',
    'zohomail.com',
    'zohomail.in',
    'gmx.com',
    'yandex.com',
    'mail.com',
    'inbox.com',
    'tutanota.com',
    'tuta.com',
    'fastmail.com',
]);
function isValidEmailFormat(val) {
    const email = String(val || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return false;
    const domain = email.split('@')[1] || '';
    if (!domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain))
        return false;
    return true;
}
function loadLocalStore() {
    try {
        if (fs_1.default.existsSync(DATA_FILE)) {
            const raw = JSON.parse(fs_1.default.readFileSync(DATA_FILE, 'utf8'));
            if (Array.isArray(raw.profiles))
                raw.profiles.forEach(([k, v]) => poolingProfiles.set(k, v));
            if (Array.isArray(raw.rides))
                raw.rides.forEach(([k, v]) => exports.poolingRides.set(k, v));
            if (Array.isArray(raw.bookings))
                raw.bookings.forEach(([k, v]) => poolingBookings.set(k, v));
            if (Array.isArray(raw.chats))
                raw.chats.forEach(([k, v]) => poolingChats.set(k, v));
            if (Array.isArray(raw.alerts))
                raw.alerts.forEach(([k, v]) => poolingAlerts.set(k, v));
            if (Array.isArray(raw.blocks))
                raw.blocks.forEach(([k, v]) => poolingBlocks.set(k, v));
            if (Array.isArray(raw.reports))
                raw.reports.forEach(([k, v]) => poolingReports.set(k, v));
            if (Array.isArray(raw.terminatedEmails))
                raw.terminatedEmails.forEach((em) => {
                    if (typeof em === 'string' && em.trim())
                        terminatedEmails.add(em.trim().toLowerCase());
                });
            if (Array.isArray(raw.accountPhones))
                raw.accountPhones.forEach(([k, v]) => {
                    if (typeof k === 'string' && typeof v === 'string' && v.trim())
                        accountPhones.set(k, v.trim());
                });
            if (Array.isArray(raw.accountUniversityEmails))
                raw.accountUniversityEmails.forEach(([k, v]) => {
                    if (typeof k === 'string' && typeof v === 'string' && v.trim())
                        accountUniversityEmails.set(k, v.trim().toLowerCase());
                });
            if (Array.isArray(raw.accountStudentProfiles))
                raw.accountStudentProfiles.forEach(([k, v]) => {
                    if (typeof k === 'string' && v && typeof v === 'object')
                        accountStudentProfiles.set(k, v);
                });
        }
    }
    catch (err) {
        console.warn('[Pooling] Local store load notice:', err);
    }
}
loadLocalStore();
let poolingWriteQueue = Promise.resolve();
function writeLocalStore() {
    const payload = JSON.stringify({
        profiles: Array.from(poolingProfiles.entries()),
        rides: Array.from(exports.poolingRides.entries()),
        bookings: Array.from(poolingBookings.entries()),
        chats: Array.from(poolingChats.entries()),
        alerts: Array.from(poolingAlerts.entries()),
        blocks: Array.from(poolingBlocks.entries()),
        reports: Array.from(poolingReports.entries()),
        terminatedEmails: Array.from(terminatedEmails.values()),
        accountPhones: Array.from(accountPhones.entries()),
        accountUniversityEmails: Array.from(accountUniversityEmails.entries()),
        accountStudentProfiles: Array.from(accountStudentProfiles.entries()),
    }, null, 2);
    poolingWriteQueue = poolingWriteQueue.then(() => __awaiter(this, void 0, void 0, function* () {
        const tmp = `${DATA_FILE}.tmp`;
        yield fs_1.default.promises.writeFile(tmp, payload, 'utf8');
        yield fs_1.default.promises.rename(tmp, DATA_FILE);
    })).catch((err) => {
        console.warn('[Pooling] Local store write notice:', err);
    });
}
function currentPoolingRecords() {
    return [
        ...Array.from(poolingProfiles, ([id, data]) => ({ scope: 'pooling_profile', id, data })),
        ...Array.from(exports.poolingRides, ([id, data]) => ({ scope: 'pooling_ride', id, data })),
        ...Array.from(poolingBookings, ([id, data]) => ({ scope: 'pooling_booking', id, data })),
        ...Array.from(poolingChats, ([id, data]) => ({ scope: 'pooling_chat', id, data })),
        ...Array.from(poolingAlerts, ([id, data]) => ({ scope: 'pooling_alert', id, data })),
        ...Array.from(poolingBlocks, ([id, data]) => ({ scope: 'pooling_block', id, data })),
        ...Array.from(poolingReports, ([id, data]) => ({ scope: 'pooling_report', id, data })),
        ...Array.from(terminatedEmails, (email) => ({ scope: 'pooling_blocked', id: email, data: { email } })),
        ...Array.from(accountPhones, ([id, phone]) => ({ scope: 'account_phone', id, data: { phone } })),
        ...Array.from(accountUniversityEmails, ([id, universityEmail]) => ({ scope: 'account_university_email', id, data: { universityEmail } })),
        ...Array.from(accountStudentProfiles, ([id, data]) => ({ scope: 'account_student_profile', id, data })),
    ];
}
const recordKey = ({ scope, id }) => `${scope}:${id}`;
let persisted = new Map();
let lastRefresh = 0;
let lastRidesRefresh = 0;
let version = 0;
let refreshPromise;
let ridesRefreshPromise;
let writeQueue = Promise.resolve();
function syncPoolingRidesFromDb() {
    return __awaiter(this, arguments, void 0, function* (force = false) {
        if (!marketplaceRecords_1.usesMarketplaceDatabase)
            return;
        if (lastRefresh === 0) {
            yield refreshPoolingStore(true);
            return;
        }
        if (!force && Date.now() - lastRidesRefresh < 700)
            return;
        ridesRefreshPromise !== null && ridesRefreshPromise !== void 0 ? ridesRefreshPromise : (ridesRefreshPromise = (() => __awaiter(this, void 0, void 0, function* () {
            const rev = version;
            const rows = yield Promise.race([
                (0, marketplaceRecords_1.readPoolingRidesOnly)(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Rides sync timeout')), 1400)),
            ]);
            if (rev !== version)
                return;
            const seenIds = new Set();
            for (const { id, data } of rows) {
                seenIds.add(id);
                const ride = data;
                exports.poolingRides.set(id, ride);
                const rec = { scope: 'pooling_ride', id, data: ride };
                persisted.set(recordKey(rec), { record: rec, json: JSON.stringify(ride) });
            }
            for (const existingId of Array.from(exports.poolingRides.keys())) {
                if (!seenIds.has(existingId)) {
                    exports.poolingRides.delete(existingId);
                    persisted.delete(recordKey({ scope: 'pooling_ride', id: existingId }));
                }
            }
            lastRidesRefresh = Date.now();
        }))()
            .catch((err) => {
            console.warn('[Pooling] Rides sync notice:', err === null || err === void 0 ? void 0 : err.message);
        })
            .finally(() => {
            ridesRefreshPromise = undefined;
        }));
        yield ridesRefreshPromise;
    });
}
function refreshPoolingStore() {
    return __awaiter(this, arguments, void 0, function* (force = false) {
        if (!marketplaceRecords_1.usesMarketplaceDatabase)
            return;
        if (!force && Date.now() - lastRefresh < 3000)
            return;
        refreshPromise !== null && refreshPromise !== void 0 ? refreshPromise : (refreshPromise = (() => __awaiter(this, void 0, void 0, function* () {
            yield writeQueue;
            const rev = version;
            let records = yield Promise.race([
                (0, marketplaceRecords_1.readPoolingRecords)(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('DB refresh timeout')), 1800)),
            ]);
            if (lastRefresh === 0 && records.length === 0) {
                const localSeed = currentPoolingRecords();
                if (localSeed.length > 0) {
                    yield (0, marketplaceRecords_1.seedMarketplaceRecords)(localSeed).catch(() => { });
                    records = yield (0, marketplaceRecords_1.readPoolingRecords)();
                }
            }
            if (rev !== version)
                return;
            poolingProfiles.clear();
            exports.poolingRides.clear();
            poolingBookings.clear();
            poolingChats.clear();
            poolingAlerts.clear();
            poolingBlocks.clear();
            poolingReports.clear();
            terminatedEmails.clear();
            accountPhones.clear();
            accountUniversityEmails.clear();
            accountStudentProfiles.clear();
            for (const { scope, id, data } of records) {
                if (scope === 'pooling_profile')
                    poolingProfiles.set(id, data);
                if (scope === 'pooling_ride')
                    exports.poolingRides.set(id, data);
                if (scope === 'pooling_booking')
                    poolingBookings.set(id, data);
                if (scope === 'pooling_chat')
                    poolingChats.set(id, data);
                if (scope === 'pooling_alert')
                    poolingAlerts.set(id, data);
                if (scope === 'pooling_block')
                    poolingBlocks.set(id, data);
                if (scope === 'pooling_report')
                    poolingReports.set(id, data);
                if (scope === 'pooling_blocked')
                    terminatedEmails.add(String((data === null || data === void 0 ? void 0 : data.email) || id).trim().toLowerCase());
                if (scope === 'account_phone') {
                    const ph = String((data === null || data === void 0 ? void 0 : data.phone) || '').trim();
                    if (ph)
                        accountPhones.set(id, ph);
                }
                if (scope === 'account_university_email') {
                    const ue = String((data === null || data === void 0 ? void 0 : data.universityEmail) || '').trim().toLowerCase();
                    if (ue)
                        accountUniversityEmails.set(id, ue);
                }
                if (scope === 'account_student_profile' && data && typeof data === 'object') {
                    accountStudentProfiles.set(id, data);
                }
            }
            persisted = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
            const nowTs = Date.now();
            lastRefresh = nowTs;
            lastRidesRefresh = nowTs;
        }))()
            .catch((err) => {
            console.warn('[Pooling] Refresh PostgreSQL notice:', err === null || err === void 0 ? void 0 : err.message);
        })
            .finally(() => {
            refreshPromise = undefined;
        }));
        yield refreshPromise;
    });
}
function savePoolingStore() {
    if (!marketplaceRecords_1.usesMarketplaceDatabase) {
        writeLocalStore();
        return Promise.resolve();
    }
    version++;
    const write = writeQueue.then(() => __awaiter(this, void 0, void 0, function* () {
        var _a;
        const records = currentPoolingRecords();
        const next = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
        const changes = [];
        for (const [key, entry] of next) {
            if (((_a = persisted.get(key)) === null || _a === void 0 ? void 0 : _a.json) !== entry.json)
                changes.push(entry.record);
        }
        for (const [key, { record }] of persisted) {
            if (!next.has(key))
                changes.push({ scope: record.scope, id: record.id, data: null });
        }
        yield (0, marketplaceRecords_1.writeMarketplaceChanges)(changes);
        for (const change of changes) {
            const key = recordKey(change);
            const saved = next.get(key);
            if (saved)
                persisted.set(key, saved);
            else
                persisted.delete(key);
        }
        setImmediate(writeLocalStore);
    }));
    writeQueue = write.catch((err) => {
        console.warn('[Pooling] Save PostgreSQL notice:', err === null || err === void 0 ? void 0 : err.message);
    });
    return write;
}
router.use((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    if (req.path !== '/rides/search' && !(req.method === 'POST' && req.path.endsWith('/book'))) {
        yield refreshPoolingStore();
    }
    const { userEmail } = getUserContext(req);
    if (userEmail && isAccountTerminated(userEmail)) {
        return res.status(403).json({ success: false, message: 'This account has been terminated by After Brakes Admin.' });
    }
    next();
}));
function getUserContext(req) {
    const userId = String(req.userId || '').trim();
    const userEmail = String(req.userEmail || '').trim().toLowerCase();
    return { userId, userEmail };
}
function isConcreteUserId(userId) {
    const clean = (userId || '').trim();
    return Boolean(clean && clean !== 'fallback_user_id');
}
function findPoolingProfile(userId, userEmail) {
    var _a;
    if (isConcreteUserId(userId) && poolingProfiles.has(`pool-${userId}`)) {
        return poolingProfiles.get(`pool-${userId}`);
    }
    for (const profile of poolingProfiles.values()) {
        if ((isConcreteUserId(userId) && profile.userId === userId) || (userEmail && ((_a = profile.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === userEmail)) {
            return profile;
        }
    }
    return undefined;
}
function hasVerifiedPoolingProfileForUser(userId, userEmail) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const cleanUserId = String(userId || '').trim();
        const cleanEmail = String(userEmail || '').trim().toLowerCase();
        if (!cleanUserId && !cleanEmail)
            return false;
        yield refreshPoolingStore().catch(() => { });
        return Boolean((_a = findPoolingProfile(cleanUserId, cleanEmail)) === null || _a === void 0 ? void 0 : _a.verified);
    });
}
(0, hostRoleGuard_1.registerPoolingProfileChecker)(hasVerifiedPoolingProfileForUser);
function ownsUser(targetUserId, targetEmail, userId, userEmail) {
    return Boolean((isConcreteUserId(userId) && isConcreteUserId(targetUserId) && targetUserId === userId) ||
        (userEmail && targetEmail && targetEmail.trim().toLowerCase() === userEmail));
}
const hasBlocked = (block, blocker, blocked) => ownsUser(block.blockerUserId, block.blockerEmail, blocker.userId, (blocker.email || '').trim().toLowerCase()) &&
    ownsUser(block.blockedUserId, block.blockedEmail, blocked.userId, (blocked.email || '').trim().toLowerCase());
const findBlock = (blocker, blocked) => Array.from(poolingBlocks.values()).find(block => hasBlocked(block, blocker, blocked));
const isBlockedBetween = (a, b) => Boolean(findBlock(a, b) || findBlock(b, a));
function getPoolingRideDepartureMs(date, time) {
    var _a;
    const cleanDate = String(date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate))
        return null;
    const match = String(time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!match) {
        const endOfDay = Date.parse(`${cleanDate}T23:59:59+05:30`);
        return Number.isFinite(endOfDay) ? endOfDay : null;
    }
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const meridiem = (_a = match[3]) === null || _a === void 0 ? void 0 : _a.toUpperCase();
    if (meridiem === 'PM' && hours < 12)
        hours += 12;
    else if (meridiem === 'AM' && hours === 12)
        hours = 0;
    const hh = String(Math.max(0, Math.min(23, hours))).padStart(2, '0');
    const mm = String(Math.max(0, Math.min(59, minutes))).padStart(2, '0');
    const ms = Date.parse(`${cleanDate}T${hh}:${mm}:00+05:30`);
    return Number.isFinite(ms) ? ms : null;
}
function isPoolingRideExpired(ride, nowMs = Date.now()) {
    const departureMs = getPoolingRideDepartureMs(ride.date, ride.time);
    if (departureMs !== null) {
        return nowMs > departureMs;
    }
    const todayIst = new Date(nowMs + 330 * 60000).toISOString().slice(0, 10);
    return String(ride.date || '').slice(0, 10) < todayIst;
}
function pruneExpiredUnbookedRides() {
    const nowMs = Date.now();
    const bookedRideIds = new Set(Array.from(poolingBookings.values()).map(b => b.rideId));
    let removed = false;
    for (const [id, ride] of exports.poolingRides.entries()) {
        const hasBooking = bookedRideIds.has(ride.id) || ride.availableSeats < ride.totalSeats;
        if (isPoolingRideExpired(ride, nowMs) && !hasBooking) {
            exports.poolingRides.delete(id);
            removed = true;
        }
    }
    if (removed) {
        lastRefresh = Date.now();
        void savePoolingStore();
    }
    return removed;
}
const DEFAULT_POOL_RADIUS_KM = 12;
const geocodeCache = new Map();
const GENERIC_PLACE_WORDS = new Set([
    'india', 'tamil', 'nadu', 'karnataka', 'kerala', 'andhra', 'telangana', 'maharashtra',
    'chennai', 'bengaluru', 'bangalore', 'hyderabad', 'mumbai', 'delhi', 'pune', 'coimbatore',
    'metropolitan', 'area', 'district', 'city', 'town', 'village', 'road', 'street', 'main',
    'cross', 'lane', 'avenue', 'nagar', 'colony', 'phase', 'sector', 'block', 'stage', 'gate',
    'near', 'opp', 'opposite', 'university', 'college', 'institute', 'campus', 'station', 'stop',
]);
function resolvePlaceCoords(placeName) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        var _d;
        const key = placeName.trim().toLowerCase();
        if (!key || key.length < 2)
            return null;
        if (geocodeCache.has(key))
            return (_d = geocodeCache.get(key)) !== null && _d !== void 0 ? _d : null;
        try {
            const clean = placeName.trim();
            const [arcRes, nomRes] = yield Promise.all([
                fetch(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&SingleLine=${encodeURIComponent(clean)}&countryCode=IND&category=${encodeURIComponent('POI,Address,Postal,Populated Place')}&maxLocations=1`, { signal: AbortSignal.timeout(1800) })
                    .then(r => (r.ok ? r.json() : null))
                    .catch(() => null),
                fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(clean)}`, {
                    headers: { 'User-Agent': 'AfterBrakes-PoolingSearch/1.0' },
                    signal: AbortSignal.timeout(1800),
                })
                    .then(r => (r.ok ? r.json() : null))
                    .catch(() => null),
            ]);
            const firstNom = Array.isArray(nomRes) ? nomRes[0] : undefined;
            const nomLat = (firstNom === null || firstNom === void 0 ? void 0 : firstNom.lat) ? Number(firstNom.lat) : NaN;
            const nomLng = (firstNom === null || firstNom === void 0 ? void 0 : firstNom.lon) ? Number(firstNom.lon) : NaN;
            const firstArc = (_a = arcRes === null || arcRes === void 0 ? void 0 : arcRes.candidates) === null || _a === void 0 ? void 0 : _a[0];
            const arcScore = typeof (firstArc === null || firstArc === void 0 ? void 0 : firstArc.score) === 'number' ? firstArc.score : 0;
            const arcLat = Number((_b = firstArc === null || firstArc === void 0 ? void 0 : firstArc.location) === null || _b === void 0 ? void 0 : _b.y);
            const arcLng = Number((_c = firstArc === null || firstArc === void 0 ? void 0 : firstArc.location) === null || _c === void 0 ? void 0 : _c.x);
            let coords = null;
            if (Number.isFinite(arcLat) && Number.isFinite(arcLng) && arcScore >= 75) {
                coords = { lat: arcLat, lng: arcLng };
            }
            else if (Number.isFinite(nomLat) && Number.isFinite(nomLng)) {
                coords = { lat: nomLat, lng: nomLng };
            }
            else if (Number.isFinite(arcLat) && Number.isFinite(arcLng) && arcScore >= 60) {
                coords = { lat: arcLat, lng: arcLng };
            }
            geocodeCache.set(key, coords);
            return coords;
        }
        catch (_e) {
            geocodeCache.set(key, null);
            return null;
        }
    });
}
function getLocationDistanceKm(query, candidate, qLat, qLng, cLat, cLng, radiusKm = DEFAULT_POOL_RADIUS_KM) {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery)
        return { matched: true, distanceKm: 0 };
    const hasQCoords = typeof qLat === 'number' && Number.isFinite(qLat) && typeof qLng === 'number' && Number.isFinite(qLng);
    const hasCCoords = typeof cLat === 'number' && Number.isFinite(cLat) && typeof cLng === 'number' && Number.isFinite(cLng);
    // Strict Haversine radius check when coordinates exist on both sides
    if (hasQCoords && hasCCoords) {
        const dist = (0, dealer_routes_1.calculateHaversineKm)(qLat, qLng, cLat, cLng);
        return { matched: dist <= radiusKm, distanceKm: dist };
    }
    // Fallback text matching strictly on primary locality tokens when coordinates are unavailable
    const cleanCandidate = (candidate || '').trim().toLowerCase();
    const primaryQuery = cleanQuery.split(',')[0].trim();
    const primaryCandidate = cleanCandidate.split(',')[0].trim();
    if (primaryQuery && primaryCandidate && (primaryCandidate === primaryQuery || primaryCandidate.includes(primaryQuery) || primaryQuery.includes(primaryCandidate))) {
        return { matched: true, distanceKm: radiusKm * 0.5 };
    }
    const queryWords = primaryQuery.split(/[\s\-()]+/).filter(w => w.length >= 3 && !GENERIC_PLACE_WORDS.has(w));
    const candidateWords = new Set(cleanCandidate.split(/[\s,\-()]+/).filter(w => w.length >= 3 && !GENERIC_PLACE_WORDS.has(w)));
    if (queryWords.length > 0 && queryWords.some(word => candidateWords.has(word))) {
        return { matched: true, distanceKm: radiusKm * 0.75 };
    }
    return { matched: false, distanceKm: Number.POSITIVE_INFINITY };
}
/**
 * Projects point (pLat, pLng) onto the route segment A -> B using a local
 * tangent-plane approximation centered at A->B midpoint, then computes exact
 * Haversine distance to the clamped segment point C.
 * t < 0 means upstream of start A; 0 <= t <= 1 means between A and B; t > 1 means past B.
 */
function projectPointOntoRouteSegment(pLat, pLng, aLat, aLng, bLat, bLng) {
    const midLatRad = (((aLat + bLat) / 2) * Math.PI) / 180;
    const kmPerLat = 111.32;
    const kmPerLng = Math.max(1e-6, 111.32 * Math.cos(midLatRad));
    const abX = (bLng - aLng) * kmPerLng;
    const abY = (bLat - aLat) * kmPerLat;
    const lenSq = abX * abX + abY * abY;
    const segmentLengthKm = Math.sqrt(lenSq);
    if (segmentLengthKm < 0.2) {
        return {
            t: 0,
            distanceKm: (0, dealer_routes_1.calculateHaversineKm)(pLat, pLng, aLat, aLng),
            segmentLengthKm: 0,
        };
    }
    const apX = (pLng - aLng) * kmPerLng;
    const apY = (pLat - aLat) * kmPerLat;
    const t = (apX * abX + apY * abY) / lenSq;
    const clampedT = Math.max(0, Math.min(1, t));
    const closestLat = aLat + clampedT * (bLat - aLat);
    const closestLng = aLng + clampedT * (bLng - aLng);
    const distanceKm = (0, dealer_routes_1.calculateHaversineKm)(pLat, pLng, closestLat, closestLng);
    return { t, distanceKm, segmentLengthKm };
}
function matchRideAlongRouteCorridor(qFrom, qTo, ride, qFromLat, qFromLng, qToLat, qToLng, radiusKm = DEFAULT_POOL_RADIUS_KM) {
    const hasRideCoords = typeof ride.fromLat === 'number' && Number.isFinite(ride.fromLat) &&
        typeof ride.fromLng === 'number' && Number.isFinite(ride.fromLng) &&
        typeof ride.toLat === 'number' && Number.isFinite(ride.toLat) &&
        typeof ride.toLng === 'number' && Number.isFinite(ride.toLng);
    if (!hasRideCoords)
        return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
    const hasQFrom = Boolean(qFrom.trim());
    const hasQTo = Boolean(qTo.trim());
    const hasQFromCoords = typeof qFromLat === 'number' && Number.isFinite(qFromLat) && typeof qFromLng === 'number' && Number.isFinite(qFromLng);
    const hasQToCoords = typeof qToLat === 'number' && Number.isFinite(qToLat) && typeof qToLng === 'number' && Number.isFinite(qToLng);
    if (hasQFrom && hasQTo) {
        if (!hasQFromCoords || !hasQToCoords)
            return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
        const projFrom = projectPointOntoRouteSegment(qFromLat, qFromLng, ride.fromLat, ride.fromLng, ride.toLat, ride.toLng);
        const projTo = projectPointOntoRouteSegment(qToLat, qToLng, ride.fromLat, ride.fromLng, ride.toLat, ride.toLng);
        if (projFrom.segmentLengthKm < 0.2)
            return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
        if (projFrom.distanceKm > radiusKm || projTo.distanceKm > radiusKm) {
            return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
        }
        // Enforce same travel direction: pickup must be upstream of drop along host route A -> B
        const forwardProgressKm = (projTo.t - projFrom.t) * projFrom.segmentLengthKm;
        if (forwardProgressKm <= 0.2) {
            return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
        }
        // Small +0.25km tie-breaker so exact endpoint matches rank just above mid-route corridor matches on ties
        return { matched: true, totalDistanceKm: projFrom.distanceKm + projTo.distanceKm + 0.25 };
    }
    if (hasQFrom && !hasQTo && hasQFromCoords) {
        const projFrom = projectPointOntoRouteSegment(qFromLat, qFromLng, ride.fromLat, ride.fromLng, ride.toLat, ride.toLng);
        if (projFrom.distanceKm <= radiusKm && projFrom.t <= 0.95) {
            return { matched: true, totalDistanceKm: projFrom.distanceKm + 0.25 };
        }
    }
    if (!hasQFrom && hasQTo && hasQToCoords) {
        const projTo = projectPointOntoRouteSegment(qToLat, qToLng, ride.fromLat, ride.fromLng, ride.toLat, ride.toLng);
        if (projTo.distanceKm <= radiusKm && projTo.t >= 0.05) {
            return { matched: true, totalDistanceKm: projTo.distanceKm + 0.25 };
        }
    }
    return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
}
/** Used by both search and ride alerts, so an alert finds exactly the rides a search would. null means no match. */
function matchRideToTrip(ride, trip, radiusKm = DEFAULT_POOL_RADIUS_KM) {
    const fromMatch = getLocationDistanceKm(trip.from, ride.from, trip.fromLat, trip.fromLng, ride.fromLat, ride.fromLng, radiusKm);
    const toMatch = getLocationDistanceKm(trip.to, ride.to, trip.toLat, trip.toLng, ride.toLat, ride.toLng, radiusKm);
    if (fromMatch.matched && toMatch.matched)
        return fromMatch.distanceKm + toMatch.distanceKm;
    const corridor = matchRideAlongRouteCorridor(trip.from, trip.to, ride, trip.fromLat, trip.fromLng, trip.toLat, trip.toLng, radiusKm);
    return corridor.matched ? corridor.totalDistanceKm : null;
}
// GET /api/pooling/fuel-price — Resolve Indian city/state retail petrol price cleanly
const CITY_FUEL_RATES = [
    { city: 'Chennai', price: 100.80, lat: 13.0827, lng: 80.2707, radiusKm: 52, aliases: ['chennai', 'potheri', 'kattangulathur', 'kattankulathur', 'guduvancheri', 'urapakkam', 'tambaram', 'chengalpattu', 'kanchipuram', 'kelambakkam', 'sholinganallur', 'omr', 'avadi', 'sriperumbudur', 'srm'] },
    { city: 'Puducherry', price: 96.26, lat: 11.9416, lng: 79.8083, radiusKm: 28, aliases: ['puducherry', 'pondicherry', 'pondy'] },
    { city: 'Vellore', price: 101.55, lat: 12.9165, lng: 79.1325, radiusKm: 32, aliases: ['vellore', 'katpadi'] },
    { city: 'Coimbatore', price: 101.64, lat: 11.0168, lng: 76.9558, radiusKm: 38, aliases: ['coimbatore', 'peelamedu', 'gandhipuram'] },
    { city: 'Madurai', price: 102.18, lat: 9.9252, lng: 78.1198, radiusKm: 32, aliases: ['madurai'] },
    { city: 'Tiruchirappalli', price: 101.42, lat: 10.7905, lng: 78.7047, radiusKm: 32, aliases: ['trichy', 'tiruchirappalli'] },
    { city: 'Salem', price: 101.68, lat: 11.6643, lng: 78.1460, radiusKm: 30, aliases: ['salem'] },
    { city: 'Erode', price: 101.52, lat: 11.3410, lng: 77.7172, radiusKm: 28, aliases: ['erode'] },
    { city: 'Tiruppur', price: 101.48, lat: 11.1085, lng: 77.3411, radiusKm: 28, aliases: ['tiruppur', 'tirupur'] },
    { city: 'Thanjavur', price: 101.70, lat: 10.7870, lng: 79.1378, radiusKm: 28, aliases: ['thanjavur', 'kumbakonam'] },
    { city: 'Tirunelveli', price: 102.05, lat: 8.7139, lng: 77.7567, radiusKm: 28, aliases: ['tirunelveli'] },
    { city: 'Hosur', price: 102.35, lat: 12.7409, lng: 77.8253, radiusKm: 22, aliases: ['hosur'] },
    { city: 'Bengaluru', price: 102.92, lat: 12.9716, lng: 77.5946, radiusKm: 48, aliases: ['bengaluru', 'bangalore', 'electronic city', 'whitefield', 'koramangala'] },
    { city: 'Mysuru', price: 102.56, lat: 12.2958, lng: 76.6394, radiusKm: 30, aliases: ['mysuru', 'mysore'] },
    { city: 'Mangaluru', price: 102.14, lat: 12.9141, lng: 74.8560, radiusKm: 38, aliases: ['mangaluru', 'mangalore', 'manipal', 'udupi'] },
    { city: 'Hubballi', price: 103.10, lat: 15.3647, lng: 75.1240, radiusKm: 32, aliases: ['hubballi', 'hubli', 'dharwad', 'belagavi'] },
    { city: 'Mumbai', price: 103.50, lat: 19.0760, lng: 72.8777, radiusKm: 52, aliases: ['mumbai', 'navi mumbai', 'thane'] },
    { city: 'Pune', price: 104.04, lat: 18.5204, lng: 73.8567, radiusKm: 42, aliases: ['pune', 'hinjewadi', 'pimpri'] },
    { city: 'Nagpur', price: 103.96, lat: 21.1458, lng: 79.0882, radiusKm: 34, aliases: ['nagpur'] },
    { city: 'Nashik', price: 104.12, lat: 19.9975, lng: 73.7898, radiusKm: 32, aliases: ['nashik'] },
    { city: 'Hyderabad', price: 107.46, lat: 17.3850, lng: 78.4867, radiusKm: 48, aliases: ['hyderabad', 'secunderabad', 'gachibowli', 'madhapur'] },
    { city: 'Warangal', price: 107.25, lat: 17.9689, lng: 79.5941, radiusKm: 30, aliases: ['warangal'] },
    { city: 'Visakhapatnam', price: 108.35, lat: 17.6868, lng: 83.2185, radiusKm: 36, aliases: ['visakhapatnam', 'vizag'] },
    { city: 'Vijayawada', price: 109.10, lat: 16.5062, lng: 80.6480, radiusKm: 34, aliases: ['vijayawada', 'guntur'] },
    { city: 'Tirupati', price: 109.40, lat: 13.6288, lng: 79.4192, radiusKm: 28, aliases: ['tirupati'] },
    { city: 'New Delhi', price: 94.77, lat: 28.6139, lng: 77.2090, radiusKm: 28, aliases: ['new delhi', 'delhi'] },
    { city: 'Noida', price: 94.87, lat: 28.5355, lng: 77.3910, radiusKm: 26, aliases: ['noida', 'greater noida', 'ghaziabad'] },
    { city: 'Gurugram', price: 95.25, lat: 28.4595, lng: 77.0266, radiusKm: 26, aliases: ['gurugram', 'gurgaon', 'faridabad'] },
    { city: 'Lucknow', price: 94.69, lat: 26.8467, lng: 80.9462, radiusKm: 34, aliases: ['lucknow'] },
    { city: 'Kanpur', price: 94.75, lat: 26.4499, lng: 80.3319, radiusKm: 32, aliases: ['kanpur'] },
    { city: 'Varanasi', price: 95.10, lat: 25.3176, lng: 82.9739, radiusKm: 30, aliases: ['varanasi'] },
    { city: 'Agra', price: 94.56, lat: 27.1767, lng: 78.0081, radiusKm: 28, aliases: ['agra'] },
    { city: 'Chandigarh', price: 94.30, lat: 30.7333, lng: 76.7794, radiusKm: 28, aliases: ['chandigarh', 'mohali', 'panchkula'] },
    { city: 'Ludhiana', price: 97.62, lat: 30.9010, lng: 75.8573, radiusKm: 30, aliases: ['ludhiana', 'jalandhar'] },
    { city: 'Amritsar', price: 97.80, lat: 31.6340, lng: 74.8723, radiusKm: 30, aliases: ['amritsar'] },
    { city: 'Kolkata', price: 105.01, lat: 22.5726, lng: 88.3639, radiusKm: 42, aliases: ['kolkata', 'howrah', 'salt lake'] },
    { city: 'Kharagpur', price: 105.20, lat: 22.3460, lng: 87.2320, radiusKm: 28, aliases: ['kharagpur'] },
    { city: 'Ahmedabad', price: 94.65, lat: 23.0225, lng: 72.5714, radiusKm: 38, aliases: ['ahmedabad', 'gandhinagar'] },
    { city: 'Surat', price: 94.55, lat: 21.1702, lng: 72.8311, radiusKm: 34, aliases: ['surat'] },
    { city: 'Vadodara', price: 94.48, lat: 22.3072, lng: 73.1812, radiusKm: 30, aliases: ['vadodara', 'baroda'] },
    { city: 'Rajkot', price: 94.42, lat: 22.3039, lng: 70.8022, radiusKm: 30, aliases: ['rajkot'] },
    { city: 'Jaipur', price: 104.72, lat: 26.9124, lng: 75.7873, radiusKm: 36, aliases: ['jaipur'] },
    { city: 'Jodhpur', price: 104.88, lat: 26.2389, lng: 73.0243, radiusKm: 30, aliases: ['jodhpur'] },
    { city: 'Udaipur', price: 105.30, lat: 24.5854, lng: 73.7125, radiusKm: 28, aliases: ['udaipur', 'pilani'] },
    { city: 'Kota', price: 104.58, lat: 25.2138, lng: 75.8648, radiusKm: 28, aliases: ['kota'] },
    { city: 'Kochi', price: 107.48, lat: 9.9312, lng: 76.2673, radiusKm: 38, aliases: ['kochi', 'ernakulam'] },
    { city: 'Thiruvananthapuram', price: 107.56, lat: 8.5241, lng: 76.9366, radiusKm: 34, aliases: ['thiruvananthapuram', 'trivandrum'] },
    { city: 'Kozhikode', price: 106.45, lat: 11.2588, lng: 75.7804, radiusKm: 32, aliases: ['kozhikode', 'calicut'] },
    { city: 'Thrissur', price: 106.82, lat: 10.5276, lng: 76.2144, radiusKm: 28, aliases: ['thrissur'] },
    { city: 'Bhopal', price: 106.52, lat: 23.2599, lng: 77.4126, radiusKm: 34, aliases: ['bhopal'] },
    { city: 'Indore', price: 106.48, lat: 22.7196, lng: 75.8577, radiusKm: 34, aliases: ['indore'] },
    { city: 'Bhubaneswar', price: 101.11, lat: 20.2961, lng: 85.8245, radiusKm: 34, aliases: ['bhubaneswar', 'cuttack', 'rourkela'] },
    { city: 'Patna', price: 105.53, lat: 25.5941, lng: 85.1376, radiusKm: 34, aliases: ['patna'] },
    { city: 'Ranchi', price: 97.81, lat: 23.3441, lng: 85.3096, radiusKm: 32, aliases: ['ranchi', 'jamshedpur'] },
    { city: 'Raipur', price: 100.44, lat: 21.2514, lng: 81.6296, radiusKm: 32, aliases: ['raipur', 'bhilai'] },
    { city: 'Guwahati', price: 98.19, lat: 26.1445, lng: 91.7362, radiusKm: 34, aliases: ['guwahati'] },
    { city: 'Dehradun', price: 93.45, lat: 30.3165, lng: 78.0322, radiusKm: 34, aliases: ['dehradun', 'roorkee'] },
    { city: 'Goa', price: 96.56, lat: 15.4909, lng: 73.8278, radiusKm: 38, aliases: ['goa', 'panaji'] },
];
const STATE_FUEL_DEFAULT_RATES = [
    { keys: ['tamil nadu', 'tn'], defaultCity: 'Tamil Nadu', price: 101.40 },
    { keys: ['puducherry', 'pondicherry'], defaultCity: 'Puducherry', price: 96.26 },
    { keys: ['karnataka'], defaultCity: 'Karnataka', price: 102.92 },
    { keys: ['maharashtra'], defaultCity: 'Maharashtra', price: 103.85 },
    { keys: ['telangana'], defaultCity: 'Telangana', price: 107.46 },
    { keys: ['andhra pradesh'], defaultCity: 'Andhra Pradesh', price: 108.90 },
    { keys: ['kerala'], defaultCity: 'Kerala', price: 107.20 },
    { keys: ['delhi'], defaultCity: 'New Delhi', price: 94.77 },
    { keys: ['uttar pradesh'], defaultCity: 'Uttar Pradesh', price: 94.82 },
    { keys: ['haryana'], defaultCity: 'Haryana', price: 95.25 },
    { keys: ['punjab'], defaultCity: 'Punjab', price: 97.45 },
    { keys: ['chandigarh'], defaultCity: 'Chandigarh', price: 94.30 },
    { keys: ['west bengal'], defaultCity: 'West Bengal', price: 105.01 },
    { keys: ['gujarat'], defaultCity: 'Gujarat', price: 94.65 },
    { keys: ['rajasthan'], defaultCity: 'Rajasthan', price: 104.72 },
    { keys: ['madhya pradesh'], defaultCity: 'Madhya Pradesh', price: 106.50 },
    { keys: ['odisha', 'orissa'], defaultCity: 'Odisha', price: 101.11 },
    { keys: ['bihar'], defaultCity: 'Bihar', price: 105.53 },
    { keys: ['jharkhand'], defaultCity: 'Jharkhand', price: 97.81 },
    { keys: ['chhattisgarh'], defaultCity: 'Chhattisgarh', price: 100.44 },
    { keys: ['assam'], defaultCity: 'Assam', price: 98.19 },
    { keys: ['uttarakhand'], defaultCity: 'Uttarakhand', price: 93.45 },
    { keys: ['goa'], defaultCity: 'Goa', price: 96.56 },
];
function resolveFuelPriceForLocation(params) {
    var _a;
    (0, liveFuelPrices_1.ensureLiveFuelPricesFresh)();
    const snap = (0, liveFuelPrices_1.getLiveFuelSnapshot)();
    const qCity = String(params.city || '').trim();
    const qState = String(params.state || '').trim();
    const qLoc = String(params.location || '').trim();
    const lat = Number(params.lat);
    const lng = Number(params.lng);
    // Helper: prefer live daily price for a city, then live price for its state, then static baseline
    const priceWithLive = (cityName, stateName, fallbackPrice) => {
        const liveCity = (0, liveFuelPrices_1.getLiveCityFuelPrice)(cityName);
        if (liveCity !== undefined)
            return { price: liveCity, source: 'live' };
        if (stateName) {
            const liveState = (0, liveFuelPrices_1.getLiveStateFuelPrice)(stateName);
            if (liveState !== undefined)
                return { price: liveState, source: 'live' };
        }
        return { price: fallbackPrice, source: 'fallback' };
    };
    const inferStateForCity = (cityLower) => {
        if (['chennai', 'vellore', 'coimbatore', 'madurai', 'tiruchirappalli', 'salem', 'erode', 'tiruppur', 'thanjavur'].includes(cityLower))
            return 'tamil nadu';
        if (['bengaluru', 'bangalore', 'mysuru', 'mangaluru', 'hubballi'].includes(cityLower))
            return 'karnataka';
        if (['mumbai', 'pune', 'nagpur', 'nashik', 'thane'].includes(cityLower))
            return 'maharashtra';
        if (['hyderabad', 'warangal'].includes(cityLower))
            return 'telangana';
        if (['visakhapatnam', 'vijayawada', 'tirupati'].includes(cityLower))
            return 'andhra pradesh';
        if (['kochi', 'thiruvananthapuram', 'kozhikode'].includes(cityLower))
            return 'kerala';
        if (['delhi', 'new delhi'].includes(cityLower))
            return 'delhi';
        if (['noida', 'lucknow', 'kanpur', 'varanasi', 'agra'].includes(cityLower))
            return 'uttar pradesh';
        if (['gurugram', 'gurgaon', 'faridabad'].includes(cityLower))
            return 'haryana';
        if (['chandigarh'].includes(cityLower))
            return 'chandigarh';
        if (['jaipur', 'udaipur', 'jodhpur'].includes(cityLower))
            return 'rajasthan';
        if (['ahmedabad', 'surat', 'vadodara', 'rajkot'].includes(cityLower))
            return 'gujarat';
        if (['kolkata'].includes(cityLower))
            return 'west bengal';
        if (['bhubaneswar'].includes(cityLower))
            return 'odisha';
        if (['patna'].includes(cityLower))
            return 'bihar';
        if (['bhopal', 'indore'].includes(cityLower))
            return 'madhya pradesh';
        if (['raipur'].includes(cityLower))
            return 'chhattisgarh';
        if (['ranchi'].includes(cityLower))
            return 'jharkhand';
        if (['guwahati'].includes(cityLower))
            return 'assam';
        if (['dehradun'].includes(cityLower))
            return 'uttarakhand';
        if (['puducherry', 'pondicherry'].includes(cityLower))
            return 'puducherry';
        if (['panaji', 'goa'].includes(cityLower))
            return 'goa';
        return undefined;
    };
    if (qCity) {
        const directLiveCity = (0, liveFuelPrices_1.getLiveCityFuelPrice)(qCity);
        if (directLiveCity !== undefined) {
            return { city: qCity, pricePerLitre: directLiveCity, source: 'live', updatedDate: snap.updatedDate };
        }
    }
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
        let best = null;
        for (const c of CITY_FUEL_RATES) {
            const dist = (0, dealer_routes_1.calculateHaversineKm)(lat, lng, c.lat, c.lng);
            if (dist <= c.radiusKm && (!best || dist < best.dist)) {
                best = { city: c.city, price: c.price, dist };
            }
        }
        if (best) {
            const resolved = priceWithLive(best.city, inferStateForCity(best.city.toLowerCase()), best.price);
            return { city: best.city, pricePerLitre: resolved.price, source: resolved.source, updatedDate: snap.updatedDate };
        }
    }
    const hay = `${qCity} ${qLoc}`.toLowerCase().trim();
    if (hay) {
        for (const c of CITY_FUEL_RATES) {
            if (c.aliases.some(a => hay.includes(a)) || hay.includes(c.city.toLowerCase())) {
                const resolved = priceWithLive(c.city, inferStateForCity(c.city.toLowerCase()), c.price);
                return { city: c.city, pricePerLitre: resolved.price, source: resolved.source, updatedDate: snap.updatedDate };
            }
        }
    }
    const stateHay = `${qState} ${qLoc}`.toLowerCase();
    const stateHit = STATE_FUEL_DEFAULT_RATES.find(s => s.keys.some(k => stateHay.includes(k)));
    if (stateHit) {
        const liveState = (_a = (0, liveFuelPrices_1.getLiveStateFuelPrice)(stateHit.defaultCity)) !== null && _a !== void 0 ? _a : stateHit.keys.map(k => (0, liveFuelPrices_1.getLiveStateFuelPrice)(k)).find(v => v !== undefined);
        return {
            city: qCity || stateHit.defaultCity,
            pricePerLitre: liveState !== null && liveState !== void 0 ? liveState : stateHit.price,
            source: liveState !== undefined ? 'live' : 'fallback',
            updatedDate: snap.updatedDate,
        };
    }
    return {
        city: qCity || 'India Avg',
        pricePerLitre: 101.5,
        source: 'fallback',
        updatedDate: snap.updatedDate,
    };
}
function calculateRoadDistanceKm(lat1, lng1, lat2, lng2) {
    return (0, poolingFare_1.roadDistanceKm)((0, dealer_routes_1.calculateHaversineKm)(lat1, lng1, lat2, lng2));
}
/** What anyone may see before booking. The host's phone, email and account id stay private until then. */
function toPublicRide(ride) {
    const { hostPhone: _phone, hostEmail: _email, hostUserId: _userId } = ride, publicRide = __rest(ride, ["hostPhone", "hostEmail", "hostUserId"]);
    return publicRide;
}
/** Hosts see who is coming and how to reach them, not the photos of their ID card. */
function toHostBooking(booking) {
    const { passengerCollegeIdFrontUrl: _front, passengerCollegeIdBackUrl: _back } = booking, hostBooking = __rest(booking, ["passengerCollegeIdFrontUrl", "passengerCollegeIdBackUrl"]);
    return hostBooking;
}
function calculateHailerTripFare(params) {
    const { ride } = params;
    const mileageKmpl = (0, poolingFare_1.resolveMileage)(ride.mileageKmpl, ride.vehicleType);
    const fuelPricePerLitre = typeof ride.fuelPricePerLitre === 'number' && Number.isFinite(ride.fuelPricePerLitre) && ride.fuelPricePerLitre > 0
        ? ride.fuelPricePerLitre
        : resolveFuelPriceForLocation({
            location: ride.from,
            lat: ride.fromLat,
            lng: ride.fromLng,
        }).pricePerLitre;
    const hasTripCoords = typeof params.pickupLat === 'number' && Number.isFinite(params.pickupLat) &&
        typeof params.pickupLng === 'number' && Number.isFinite(params.pickupLng) &&
        typeof params.dropLat === 'number' && Number.isFinite(params.dropLat) &&
        typeof params.dropLng === 'number' && Number.isFinite(params.dropLng);
    const hasRideCoords = typeof ride.fromLat === 'number' && Number.isFinite(ride.fromLat) &&
        typeof ride.fromLng === 'number' && Number.isFinite(ride.fromLng) &&
        typeof ride.toLat === 'number' && Number.isFinite(ride.toLat) &&
        typeof ride.toLng === 'number' && Number.isFinite(ride.toLng);
    let distanceKm;
    if (hasTripCoords) {
        distanceKm = calculateRoadDistanceKm(params.pickupLat, params.pickupLng, params.dropLat, params.dropLng);
    }
    else if (hasRideCoords) {
        distanceKm = calculateRoadDistanceKm(ride.fromLat, ride.fromLng, ride.toLat, ride.toLng);
    }
    if (distanceKm !== undefined) {
        const pricePerSeat = (0, poolingFare_1.fuelSharePerSeat)({ distanceKm, mileageKmpl, fuelPricePerLitre, seatsOffered: ride.totalSeats });
        return { pricePerSeat, distanceKm, mileageKmpl, fuelPricePerLitre };
    }
    const fallbackFare = typeof ride.pricePerSeat === 'number' && Number.isFinite(ride.pricePerSeat) && ride.pricePerSeat > 0
        ? Math.min(1000, Math.max(1, Math.round(ride.pricePerSeat)))
        : 50;
    return { pricePerSeat: fallbackFare, mileageKmpl, fuelPricePerLitre };
}
router.get('/fuel-price', (req, res) => {
    const result = resolveFuelPriceForLocation({
        city: String(req.query.city || ''),
        state: String(req.query.state || ''),
        location: String(req.query.location || ''),
        lat: Number(req.query.lat),
        lng: Number(req.query.lng),
    });
    return res.json(Object.assign({ success: true }, result));
});
router.get('/fuel-prices/live', (_req, res) => {
    (0, liveFuelPrices_1.ensureLiveFuelPricesFresh)();
    return res.json(Object.assign({ success: true }, (0, liveFuelPrices_1.getLiveFuelSnapshot)()));
});
// GET /api/pooling/profile
router.get('/profile', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const profile = findPoolingProfile(userId, userEmail);
    const studentDetails = resolveUserStudentDetails(userId, userEmail);
    const prefillName = (profile === null || profile === void 0 ? void 0 : profile.name) || ((_a = (0, auth_controller_1.getUserProfileForUser)(userId, userEmail)) === null || _a === void 0 ? void 0 : _a.name) || '';
    const prefillPhone = (profile === null || profile === void 0 ? void 0 : profile.phone) || (yield resolveUserPhone(userId, userEmail, ''));
    const prefillUniversityEmail = (profile === null || profile === void 0 ? void 0 : profile.universityEmail) ||
        studentDetails.universityEmail ||
        resolveUserUniversityEmail(userId, userEmail);
    const prefillCollegeName = (profile === null || profile === void 0 ? void 0 : profile.collegeName) || studentDetails.collegeName || '';
    const prefillCollegeIdFrontUrl = (profile === null || profile === void 0 ? void 0 : profile.collegeIdFrontUrl) || studentDetails.collegeIdFrontUrl || '';
    const prefillCollegeIdBackUrl = (profile === null || profile === void 0 ? void 0 : profile.collegeIdBackUrl) || studentDetails.collegeIdBackUrl || '';
    return res.json({
        success: true,
        hasProfile: Boolean(profile === null || profile === void 0 ? void 0 : profile.verified),
        profile: profile
            ? Object.assign(Object.assign(Object.assign({}, profile), (prefillName && !profile.name ? { name: prefillName } : {})), (prefillUniversityEmail ? { universityEmail: prefillUniversityEmail } : {})) : null,
        prefill: {
            name: prefillName || '',
            phone: prefillPhone || '',
            universityEmail: prefillUniversityEmail || '',
            collegeName: prefillCollegeName,
            collegeIdFrontUrl: prefillCollegeIdFrontUrl,
            collegeIdBackUrl: prefillCollegeIdBackUrl,
        },
    });
}));
// POST /api/pooling/profile
router.post('/profile', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    // Enforce mutual exclusivity: an account can host either Rentals OR Student Pooling, not both
    const dealerCheck = yield (0, dealer_routes_1.findDealerForUser)(userId, userEmail).catch(() => ({ isDealer: false, isPendingReview: false }));
    if (dealerCheck.isDealer || dealerCheck.isPendingReview) {
        return res.status(409).json({
            success: false,
            code: 'HOST_ROLE_CONFLICT',
            message: 'This account is already registered as a rental host. Each account can host either rentals or pooling.',
        });
    }
    const { phone, universityEmail, collegeName, collegeIdFrontUrl, collegeIdBackUrl, dlUrl, dlBackUrl, upiId, name } = req.body || {};
    const existing = findPoolingProfile(userId, userEmail);
    const storedStudent = resolveUserStudentDetails(userId, userEmail);
    const resolvedUniEmail = String(universityEmail || (existing === null || existing === void 0 ? void 0 : existing.universityEmail) || storedStudent.universityEmail || resolveUserUniversityEmail(userId, userEmail) || '')
        .trim()
        .toLowerCase();
    const resolvedCollegeName = String(collegeName || (existing === null || existing === void 0 ? void 0 : existing.collegeName) || storedStudent.collegeName || '').trim();
    const resolvedCollegeIdFrontUrl = String(collegeIdFrontUrl || (existing === null || existing === void 0 ? void 0 : existing.collegeIdFrontUrl) || storedStudent.collegeIdFrontUrl || '').trim();
    const resolvedCollegeIdBackUrl = String(collegeIdBackUrl || (existing === null || existing === void 0 ? void 0 : existing.collegeIdBackUrl) || storedStudent.collegeIdBackUrl || '').trim();
    if (!isValidEmailFormat(resolvedUniEmail)) {
        return res.status(400).json({
            success: false,
            message: 'Enter university mail id.',
        });
    }
    if (!phone || !resolvedCollegeName || !resolvedCollegeIdFrontUrl || !resolvedCollegeIdBackUrl || !dlUrl || !dlBackUrl || !String(upiId || '').trim()) {
        return res.status(400).json({
            success: false,
            message: 'Phone number, valid University Email, College Name, College ID (front & back), Driving Licence (front & back), and UPI ID are required.',
        });
    }
    const id = (existing === null || existing === void 0 ? void 0 : existing.id) || (userId ? `pool-${userId}` : `pool-${Date.now()}`);
    const now = new Date().toISOString();
    const record = {
        id,
        userId: userId || (existing === null || existing === void 0 ? void 0 : existing.userId) || id,
        email: userEmail || (existing === null || existing === void 0 ? void 0 : existing.email) || '',
        name: String(name || (existing === null || existing === void 0 ? void 0 : existing.name) || (userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student').trim(),
        phone: String(phone).trim(),
        universityEmail: resolvedUniEmail,
        collegeName: resolvedCollegeName,
        collegeIdFrontUrl: resolvedCollegeIdFrontUrl,
        collegeIdBackUrl: resolvedCollegeIdBackUrl,
        dlUrl: String(dlUrl),
        dlBackUrl: String(dlBackUrl),
        upiId: String(upiId).trim(),
        verified: true,
        createdAt: (existing === null || existing === void 0 ? void 0 : existing.createdAt) || now,
        updatedAt: now,
    };
    poolingProfiles.set(id, record);
    if (record.name) {
        for (const ride of exports.poolingRides.values()) {
            if (ownsUser(ride.hostUserId, ride.hostEmail, record.userId, record.email || '') && ride.hostName !== record.name) {
                ride.hostName = record.name;
            }
        }
        for (const booking of poolingBookings.values()) {
            const rideHostEmail = ((_a = exports.poolingRides.get(booking.rideId)) === null || _a === void 0 ? void 0 : _a.hostEmail) || '';
            if (ownsUser(booking.hostUserId, rideHostEmail, record.userId, record.email || '') && booking.hostName !== record.name) {
                booking.hostName = record.name;
            }
            if (ownsUser(booking.passengerUserId, booking.passengerEmail, record.userId, record.email || '') && booking.passengerName !== record.name) {
                booking.passengerName = record.name;
            }
        }
    }
    syncUserPhoneAcrossPooling(record.userId, record.email, record.phone);
    syncUserUniversityEmail(record.userId, record.email, record.universityEmail);
    syncUserStudentDetails(record.userId, record.email, {
        collegeName: record.collegeName,
        collegeIdFrontUrl: record.collegeIdFrontUrl,
        collegeIdBackUrl: record.collegeIdBackUrl,
        universityEmail: record.universityEmail,
    });
    if (record.email) {
        (0, auth_controller_1.saveUserToStore)(record.userId, record.email, record.name, record.phone, record.universityEmail);
        if (record.name) {
            void prisma_1.prisma.user
                .updateMany({
                where: { email: { equals: record.email, mode: 'insensitive' } },
                data: { name: record.name },
            })
                .catch(() => { });
        }
    }
    lastRefresh = Date.now();
    yield savePoolingStore();
    return res.json({
        success: true,
        message: 'Student pooling verification saved.',
        profile: record,
    });
}));
function normalizePhoneDigits(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length >= 10)
        return digits.slice(-10);
    return digits.length >= 7 ? digits : '';
}
function resolveUserPhone(userId, email, fallback, userNameHint) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
        const cleanEmail = (email || '').trim().toLowerCase();
        const cachePhone = (found) => {
            const clean = found.trim();
            if (!clean)
                return '';
            if (cleanEmail)
                accountPhones.set(`email:${cleanEmail}`, clean);
            if (cleanUserId)
                accountPhones.set(`id:${cleanUserId}`, clean);
            return clean;
        };
        const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
        if ((poolingProf === null || poolingProf === void 0 ? void 0 : poolingProf.phone) && poolingProf.phone.trim()) {
            return cachePhone(poolingProf.phone);
        }
        const memUser = (0, auth_controller_1.getUserProfileForUser)(cleanUserId, cleanEmail);
        if ((memUser === null || memUser === void 0 ? void 0 : memUser.phone) &&
            memUser.phone.trim() &&
            ((cleanEmail && ((_a = memUser.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanEmail) ||
                (cleanUserId && memUser.id === cleanUserId))) {
            return cachePhone(memUser.phone);
        }
        if (cleanEmail) {
            const cached = (_b = accountPhones.get(`email:${cleanEmail}`)) === null || _b === void 0 ? void 0 : _b.trim();
            if (cached)
                return cached;
        }
        if (cleanUserId) {
            const cached = (_c = accountPhones.get(`id:${cleanUserId}`)) === null || _c === void 0 ? void 0 : _c.trim();
            if (cached)
                return cached;
        }
        for (const ride of exports.poolingRides.values()) {
            if (ownsUser(ride.hostUserId, ride.hostEmail, cleanUserId, cleanEmail) && ((_d = ride.hostPhone) === null || _d === void 0 ? void 0 : _d.trim())) {
                return cachePhone(ride.hostPhone);
            }
        }
        for (const booking of poolingBookings.values()) {
            if (ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail) &&
                ((_e = booking.passengerPhone) === null || _e === void 0 ? void 0 : _e.trim())) {
                return cachePhone(booking.passengerPhone);
            }
            const ride = exports.poolingRides.get(booking.rideId);
            if (ownsUser(booking.hostUserId, ride === null || ride === void 0 ? void 0 : ride.hostEmail, cleanUserId, cleanEmail) &&
                ((_f = booking.hostPhone) === null || _f === void 0 ? void 0 : _f.trim())) {
                return cachePhone(booking.hostPhone);
            }
        }
        for (const dealer of dealer_routes_1.memoryDealers.values()) {
            if (ownsUser(dealer.userId, dealer.email, cleanUserId, cleanEmail) && ((_g = dealer.phone) === null || _g === void 0 ? void 0 : _g.trim())) {
                return cachePhone(dealer.phone);
            }
        }
        const cleanFallback = (fallback || '').trim();
        if (cleanFallback) {
            return cachePhone(cleanFallback);
        }
        if (cleanUserId || cleanEmail) {
            try {
                const [recentRental, dealerMatch] = yield Promise.all([
                    Promise.race([
                        prisma_1.prisma.booking.findFirst({
                            where: {
                                OR: [
                                    ...(cleanUserId ? [{ userId: cleanUserId }] : []),
                                    ...(cleanEmail ? [{ customerEmail: { equals: cleanEmail, mode: 'insensitive' } }] : []),
                                ],
                            },
                            orderBy: { createdAt: 'desc' },
                            select: { customerPhone: true },
                        }),
                        new Promise((resolve) => setTimeout(() => resolve(null), 900)),
                    ]),
                    Promise.race([
                        prisma_1.prisma.dealer.findFirst({
                            where: {
                                OR: [
                                    ...(cleanUserId ? [{ userId: cleanUserId }] : []),
                                    ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' } }] : []),
                                ],
                            },
                            select: { phone: true },
                        }),
                        new Promise((resolve) => setTimeout(() => resolve(null), 900)),
                    ]),
                ]);
                const dbFound = ((_h = recentRental === null || recentRental === void 0 ? void 0 : recentRental.customerPhone) === null || _h === void 0 ? void 0 : _h.trim()) || ((_j = dealerMatch === null || dealerMatch === void 0 ? void 0 : dealerMatch.phone) === null || _j === void 0 ? void 0 : _j.trim()) || '';
                if (dbFound) {
                    return cachePhone(dbFound);
                }
            }
            catch (_k) { }
        }
        // Legacy booking fallback: if an older record lacked email or unified userId,
        // resolve by exact full name ONLY when all matching user/profile records share one unambiguous phone.
        const cleanName = String(userNameHint || '').trim().toLowerCase();
        if (cleanName.length >= 2) {
            const candidatePhones = new Map();
            const recordCandidate = (rawName, rawPhone) => {
                if (!rawName || !rawPhone)
                    return;
                if (rawName.trim().toLowerCase() !== cleanName)
                    return;
                const digits = normalizePhoneDigits(rawPhone);
                if (digits)
                    candidatePhones.set(digits, rawPhone.trim());
            };
            for (const p of poolingProfiles.values())
                recordCandidate(p.name, p.phone);
            for (const u of auth_controller_1.memoryUsers.values())
                recordCandidate(u.name, u.phone);
            for (const d of dealer_routes_1.memoryDealers.values())
                recordCandidate(d.ownerName || d.businessName, d.phone);
            for (const b of poolingBookings.values()) {
                recordCandidate(b.passengerName, b.passengerPhone);
                recordCandidate(b.hostName, b.hostPhone);
            }
            if (candidatePhones.size === 1) {
                const unambiguousPhone = Array.from(candidatePhones.values())[0];
                return cachePhone(unambiguousPhone);
            }
        }
        return '';
    });
}
function resolveUserUniversityEmail(userId, email, fallback) {
    const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
    const cleanEmail = (email || '').trim().toLowerCase();
    const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
    if ((poolingProf === null || poolingProf === void 0 ? void 0 : poolingProf.universityEmail) && isValidEmailFormat(poolingProf.universityEmail)) {
        return poolingProf.universityEmail.trim().toLowerCase();
    }
    if (cleanEmail && accountUniversityEmails.has(`email:${cleanEmail}`)) {
        return accountUniversityEmails.get(`email:${cleanEmail}`);
    }
    if (cleanUserId && accountUniversityEmails.has(`id:${cleanUserId}`)) {
        return accountUniversityEmails.get(`id:${cleanUserId}`);
    }
    const memUser = (0, auth_controller_1.getUserProfileForUser)(cleanUserId, cleanEmail);
    if ((memUser === null || memUser === void 0 ? void 0 : memUser.universityEmail) && isValidEmailFormat(memUser.universityEmail)) {
        return memUser.universityEmail.trim().toLowerCase();
    }
    return fallback && isValidEmailFormat(fallback) ? fallback.trim().toLowerCase() : '';
}
function syncUserUniversityEmail(userId, email, universityEmail) {
    const cleanUni = String(universityEmail || '').trim().toLowerCase();
    if (!isValidEmailFormat(cleanUni))
        return;
    let changed = false;
    const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanEmail && accountUniversityEmails.get(`email:${cleanEmail}`) !== cleanUni) {
        accountUniversityEmails.set(`email:${cleanEmail}`, cleanUni);
        changed = true;
    }
    if (cleanUserId && accountUniversityEmails.get(`id:${cleanUserId}`) !== cleanUni) {
        accountUniversityEmails.set(`id:${cleanUserId}`, cleanUni);
        changed = true;
    }
    const prof = findPoolingProfile(cleanUserId, cleanEmail);
    if (prof && prof.universityEmail !== cleanUni) {
        prof.universityEmail = cleanUni;
        changed = true;
    }
    for (const booking of poolingBookings.values()) {
        if (ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail)) {
            if (booking.passengerUniversityEmail !== cleanUni) {
                booking.passengerUniversityEmail = cleanUni;
                changed = true;
            }
        }
    }
    if (changed) {
        lastRefresh = Date.now();
        void savePoolingStore();
    }
}
function resolveUserStudentDetails(userId, email) {
    const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
    const cleanEmail = (email || '').trim().toLowerCase();
    const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
    const byEmail = cleanEmail ? accountStudentProfiles.get(`email:${cleanEmail}`) : undefined;
    const byId = cleanUserId ? accountStudentProfiles.get(`id:${cleanUserId}`) : undefined;
    const collegeName = String((poolingProf === null || poolingProf === void 0 ? void 0 : poolingProf.collegeName) || (byEmail === null || byEmail === void 0 ? void 0 : byEmail.collegeName) || (byId === null || byId === void 0 ? void 0 : byId.collegeName) || '').trim();
    const collegeIdFrontUrl = String((poolingProf === null || poolingProf === void 0 ? void 0 : poolingProf.collegeIdFrontUrl) || (byEmail === null || byEmail === void 0 ? void 0 : byEmail.collegeIdFrontUrl) || (byId === null || byId === void 0 ? void 0 : byId.collegeIdFrontUrl) || '').trim();
    const collegeIdBackUrl = String((poolingProf === null || poolingProf === void 0 ? void 0 : poolingProf.collegeIdBackUrl) || (byEmail === null || byEmail === void 0 ? void 0 : byEmail.collegeIdBackUrl) || (byId === null || byId === void 0 ? void 0 : byId.collegeIdBackUrl) || '').trim();
    const universityEmail = resolveUserUniversityEmail(cleanUserId, cleanEmail, (byEmail === null || byEmail === void 0 ? void 0 : byEmail.universityEmail) || (byId === null || byId === void 0 ? void 0 : byId.universityEmail) || '');
    return { collegeName, collegeIdFrontUrl, collegeIdBackUrl, universityEmail };
}
function syncUserStudentDetails(userId, email, details) {
    if (!details)
        return;
    const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanUserId && !cleanEmail)
        return;
    const existingEmail = cleanEmail ? accountStudentProfiles.get(`email:${cleanEmail}`) : undefined;
    const existingId = cleanUserId ? accountStudentProfiles.get(`id:${cleanUserId}`) : undefined;
    const nextCollegeName = String(details.collegeName || (existingEmail === null || existingEmail === void 0 ? void 0 : existingEmail.collegeName) || (existingId === null || existingId === void 0 ? void 0 : existingId.collegeName) || '').trim();
    const nextFront = String(details.collegeIdFrontUrl || (existingEmail === null || existingEmail === void 0 ? void 0 : existingEmail.collegeIdFrontUrl) || (existingId === null || existingId === void 0 ? void 0 : existingId.collegeIdFrontUrl) || '').trim();
    const nextBack = String(details.collegeIdBackUrl || (existingEmail === null || existingEmail === void 0 ? void 0 : existingEmail.collegeIdBackUrl) || (existingId === null || existingId === void 0 ? void 0 : existingId.collegeIdBackUrl) || '').trim();
    const rawUni = String(details.universityEmail || (existingEmail === null || existingEmail === void 0 ? void 0 : existingEmail.universityEmail) || (existingId === null || existingId === void 0 ? void 0 : existingId.universityEmail) || '').trim().toLowerCase();
    const nextUni = isValidEmailFormat(rawUni) ? rawUni : '';
    if (!nextCollegeName && !nextFront && !nextBack && !nextUni)
        return;
    const nextRecord = Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, (nextCollegeName ? { collegeName: nextCollegeName } : {})), (nextFront ? { collegeIdFrontUrl: nextFront } : {})), (nextBack ? { collegeIdBackUrl: nextBack } : {})), (nextUni ? { universityEmail: nextUni } : {})), { updatedAt: new Date().toISOString() });
    let changed = false;
    const keysToWrite = [
        ...(cleanEmail ? [`email:${cleanEmail}`] : []),
        ...(cleanUserId ? [`id:${cleanUserId}`] : []),
    ];
    for (const k of keysToWrite) {
        const prev = accountStudentProfiles.get(k);
        if ((prev === null || prev === void 0 ? void 0 : prev.collegeName) !== nextRecord.collegeName ||
            (prev === null || prev === void 0 ? void 0 : prev.collegeIdFrontUrl) !== nextRecord.collegeIdFrontUrl ||
            (prev === null || prev === void 0 ? void 0 : prev.collegeIdBackUrl) !== nextRecord.collegeIdBackUrl ||
            (prev === null || prev === void 0 ? void 0 : prev.universityEmail) !== nextRecord.universityEmail) {
            accountStudentProfiles.set(k, nextRecord);
            changed = true;
        }
    }
    const prof = findPoolingProfile(cleanUserId, cleanEmail);
    if (prof) {
        if (nextCollegeName && !prof.collegeName) {
            prof.collegeName = nextCollegeName;
            changed = true;
        }
        if (nextFront && !prof.collegeIdFrontUrl) {
            prof.collegeIdFrontUrl = nextFront;
            changed = true;
        }
        if (nextBack && !prof.collegeIdBackUrl) {
            prof.collegeIdBackUrl = nextBack;
            changed = true;
        }
        if (nextUni && !prof.universityEmail) {
            prof.universityEmail = nextUni;
            changed = true;
        }
    }
    for (const booking of poolingBookings.values()) {
        if (ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail)) {
            if (nextCollegeName && booking.passengerCollegeName !== nextCollegeName) {
                booking.passengerCollegeName = nextCollegeName;
                changed = true;
            }
            if (nextFront && booking.passengerCollegeIdFrontUrl !== nextFront) {
                booking.passengerCollegeIdFrontUrl = nextFront;
                changed = true;
            }
            if (nextBack && booking.passengerCollegeIdBackUrl !== nextBack) {
                booking.passengerCollegeIdBackUrl = nextBack;
                changed = true;
            }
        }
    }
    if (nextUni) {
        syncUserUniversityEmail(cleanUserId, cleanEmail, nextUni);
    }
    if (changed) {
        lastRefresh = Date.now();
        void savePoolingStore();
    }
}
function syncUserPhoneAcrossPooling(userId, email, phone) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const cleanPhone = String(phone || '').trim();
        if (!cleanPhone)
            return;
        let changed = false;
        const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
        const cleanEmail = (email || '').trim().toLowerCase();
        if (cleanEmail && accountPhones.get(`email:${cleanEmail}`) !== cleanPhone) {
            accountPhones.set(`email:${cleanEmail}`, cleanPhone);
            changed = true;
        }
        if (cleanUserId && accountPhones.get(`id:${cleanUserId}`) !== cleanPhone) {
            accountPhones.set(`id:${cleanUserId}`, cleanPhone);
            changed = true;
        }
        const prof = findPoolingProfile(cleanUserId, cleanEmail);
        if (prof && prof.phone !== cleanPhone) {
            prof.phone = cleanPhone;
            prof.updatedAt = new Date().toISOString();
            changed = true;
        }
        for (const ride of exports.poolingRides.values()) {
            if (ownsUser(ride.hostUserId, ride.hostEmail, cleanUserId, cleanEmail)) {
                if (ride.hostPhone !== cleanPhone) {
                    ride.hostPhone = cleanPhone;
                    changed = true;
                }
            }
        }
        for (const booking of poolingBookings.values()) {
            const rideHostEmail = ((_a = exports.poolingRides.get(booking.rideId)) === null || _a === void 0 ? void 0 : _a.hostEmail) || '';
            if (ownsUser(booking.hostUserId, rideHostEmail, cleanUserId, cleanEmail)) {
                if (booking.hostPhone !== cleanPhone) {
                    booking.hostPhone = cleanPhone;
                    changed = true;
                }
            }
            if (ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail)) {
                if (booking.passengerPhone !== cleanPhone) {
                    booking.passengerPhone = cleanPhone;
                    changed = true;
                }
            }
        }
        if (changed) {
            lastRefresh = Date.now();
            yield savePoolingStore();
        }
    });
}
// GET /api/pooling/my-rides
router.get('/my-rides', dealer_routes_1.authenticateDealerUser, (req, res) => {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    pruneExpiredUnbookedRides();
    const rides = Array.from(exports.poolingRides.values())
        .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail) && !isPoolingRideExpired(r))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(ride => (Object.assign(Object.assign({}, ride), { pricePerSeat: calculateHailerTripFare({ ride }).pricePerSeat })));
    return res.json({ success: true, rides });
});
// POST /api/pooling/rides
router.post('/rides', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const profile = findPoolingProfile(userId, userEmail);
    if (!profile) {
        return res.status(403).json({ success: false, message: 'Complete student pooling verification first.' });
    }
    const { from, to, fromLat, fromLng, toLat, toLng, date, time, totalSeats, vehicleType, vehicleManufacturer, vehicleModel, mileageKmpl, rcNumber } = req.body || {};
    if (!String(from || '').trim() || !String(to || '').trim() || !String(date || '').trim() || !String(time || '').trim()) {
        return res.status(400).json({ success: false, message: 'From, To, Date, and Time are required.' });
    }
    const rawRcNumber = String(rcNumber || '').trim().toUpperCase();
    if (/[^A-Z0-9]/.test(rawRcNumber)) {
        return res.status(400).json({ success: false, message: 'RC plate number cannot contain spaces or special characters.' });
    }
    const cleanRcNumber = rawRcNumber.replace(/[^A-Z0-9]/g, '');
    if (cleanRcNumber.length < 5 || cleanRcNumber.length > 15) {
        return res.status(400).json({ success: false, message: 'Please enter a valid RC plate number.' });
    }
    const cleanDate = String(date).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || isNaN(Date.parse(`${cleanDate}T00:00:00Z`))) {
        return res.status(400).json({ success: false, message: 'Enter a valid travel date (YYYY-MM-DD).' });
    }
    const nowLocal = new Date();
    const localToday = new Date(nowLocal.getTime() + 330 * 60000).toISOString().slice(0, 10);
    if (cleanDate < localToday || isPoolingRideExpired({ date: cleanDate, time: String(time).trim() })) {
        return res.status(400).json({ success: false, message: 'Past dates or departure times cannot be selected for a ride.' });
    }
    const normalizedVehicleType = vehicleType === 'scooty' ? 'scooty' : vehicleType === 'bike' ? 'bike' : 'car';
    const isTwoWheeler = normalizedVehicleType === 'bike' || normalizedVehicleType === 'scooty';
    const minMileage = isTwoWheeler ? 20 : 8;
    const mileageNum = Number(mileageKmpl);
    if (!Number.isFinite(mileageNum) || mileageNum < minMileage || mileageNum > 120) {
        return res.status(400).json({
            success: false,
            message: isTwoWheeler
                ? 'Minimum mileage for bikes and scooties is 20 km/l.'
                : 'Minimum mileage for cars is 8 km/l.',
        });
    }
    const seatsNum = Number(totalSeats);
    if (isTwoWheeler && seatsNum !== 1) {
        return res.status(400).json({ success: false, message: 'Bike and scooty pooling support strictly 1 seat.' });
    }
    if (!Number.isFinite(seatsNum) || seatsNum < 1 || seatsNum > 6) {
        return res.status(400).json({ success: false, message: 'Seats offered must be between 1 and 6.' });
    }
    const resolvedSeats = isTwoWheeler ? 1 : Math.round(seatsNum);
    let resolvedFromLat = (0, poolingFare_1.parseCoordinate)(fromLat, 90);
    let resolvedFromLng = (0, poolingFare_1.parseCoordinate)(fromLng, 180);
    let resolvedToLat = (0, poolingFare_1.parseCoordinate)(toLat, 90);
    let resolvedToLng = (0, poolingFare_1.parseCoordinate)(toLng, 180);
    // The fare depends on the distance, so a ride is only published once both ends are located.
    if (resolvedFromLat === undefined || resolvedFromLng === undefined || resolvedToLat === undefined || resolvedToLng === undefined) {
        // A lookup that failed earlier may only have been a timeout, so try those again.
        for (const place of [String(from), String(to)]) {
            const key = place.trim().toLowerCase();
            if (geocodeCache.get(key) === null)
                geocodeCache.delete(key);
        }
        const [foundFrom, foundTo] = yield Promise.all([
            resolvedFromLat === undefined || resolvedFromLng === undefined ? resolvePlaceCoords(String(from)) : null,
            resolvedToLat === undefined || resolvedToLng === undefined ? resolvePlaceCoords(String(to)) : null,
        ]);
        if (foundFrom) {
            resolvedFromLat = foundFrom.lat;
            resolvedFromLng = foundFrom.lng;
        }
        if (foundTo) {
            resolvedToLat = foundTo.lat;
            resolvedToLng = foundTo.lng;
        }
    }
    if (resolvedFromLat === undefined || resolvedFromLng === undefined || resolvedToLat === undefined || resolvedToLng === undefined) {
        return res.status(400).json({ success: false, message: 'We could not find your From or To location. Choose it from the list and try again.' });
    }
    const now = new Date().toISOString();
    const rawClientId = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.id) || '').trim();
    const id = /^ride-\d+-\d{1,6}$/.test(rawClientId) && !exports.poolingRides.has(rawClientId)
        ? rawClientId
        : `ride-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    // Always our own price for the starting city. The host's phone has no say in it.
    const resolvedFuelPrice = resolveFuelPriceForLocation({
        location: String(from).trim(),
        lat: resolvedFromLat,
        lng: resolvedFromLng,
    }).pricePerLitre;
    const cleanVehicleManufacturer = String(vehicleManufacturer || '').trim().slice(0, 60);
    const cleanVehicleModel = String(vehicleModel || '').trim().slice(0, 80);
    const ride = Object.assign(Object.assign(Object.assign({ id, hostUserId: profile.userId || userId, hostEmail: profile.email || userEmail, hostName: profile.name || ((_b = (0, auth_controller_1.getUserProfileForUser)(userId, userEmail)) === null || _b === void 0 ? void 0 : _b.name) || profile.collegeName || 'Student Host', hostPhone: profile.phone, collegeName: profile.collegeName, vehicleType: normalizedVehicleType }, (cleanVehicleManufacturer ? { vehicleManufacturer: cleanVehicleManufacturer } : {})), (cleanVehicleModel ? { vehicleModel: cleanVehicleModel } : {})), { mileageKmpl: Math.round(mileageNum * 10) / 10, fuelPricePerLitre: resolvedFuelPrice, rcNumber: cleanRcNumber, from: String(from).trim(), to: String(to).trim(), fromLat: resolvedFromLat, fromLng: resolvedFromLng, toLat: resolvedToLat, toLng: resolvedToLng, date: String(date).slice(0, 10), time: String(time).trim(), totalSeats: resolvedSeats, availableSeats: resolvedSeats, pricePerSeat: 0, status: 'ACTIVE', createdAt: now, updatedAt: now });
    ride.pricePerSeat = calculateHailerTripFare({ ride }).pricePerSeat;
    exports.poolingRides.set(id, ride);
    version++;
    const nowTs = Date.now();
    lastRefresh = nowTs;
    lastRidesRefresh = nowTs;
    if (marketplaceRecords_1.usesMarketplaceDatabase) {
        const rideRec = { scope: 'pooling_ride', id, data: ride };
        persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(ride) });
        try {
            yield (0, marketplaceRecords_1.upsertSingleMarketplaceRecord)('pooling_ride', id, ride);
        }
        catch (_c) {
            yield savePoolingStore();
        }
        setImmediate(writeLocalStore);
    }
    else {
        writeLocalStore();
    }
    setImmediate(() => {
        void notifyRideAlerts(ride).catch(err => console.error('[Pooling] Ride alerts failed:', (err === null || err === void 0 ? void 0 : err.message) || err));
    });
    return res.json({ success: true, ride });
}));
// DELETE /api/pooling/rides/:id
router.delete('/rides/:id', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.id);
    if (!exports.poolingRides.has(rideId)) {
        yield syncPoolingRidesFromDb(true);
    }
    const ride = exports.poolingRides.get(rideId);
    if (!ride || !ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail)) {
        return res.status(404).json({ success: false, message: 'Ride not found.' });
    }
    const hasActiveBookings = Array.from(poolingBookings.values()).some(b => b.rideId === rideId && b.status === 'CONFIRMED');
    if (hasActiveBookings && !isPoolingRideExpired(ride)) {
        return res.status(409).json({
            success: false,
            message: 'Cannot delete a ride that already has confirmed seat bookings.',
        });
    }
    exports.poolingRides.delete(rideId);
    version++;
    const nowTs = Date.now();
    lastRefresh = nowTs;
    lastRidesRefresh = nowTs;
    if (marketplaceRecords_1.usesMarketplaceDatabase) {
        persisted.delete(recordKey({ scope: 'pooling_ride', id: rideId }));
        try {
            yield (0, marketplaceRecords_1.deleteSingleMarketplaceRecord)('pooling_ride', rideId);
        }
        catch (_a) {
            yield savePoolingStore();
        }
        setImmediate(writeLocalStore);
    }
    else {
        writeLocalStore();
    }
    return res.json({ success: true, message: 'Ride deleted successfully.' });
}));
const MAX_ALERTS_PER_USER = 10;
const MAX_EMAILS_PER_ALERT = 3;
const MAX_HOST_EMAILS_PER_RIDER = 6;
const hostEmailCounts = new Map();
const todayInIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const shortPlace = (place) => String(place || '').split(',')[0].trim();
/** Tells the host in the background: a notification in the Android app, otherwise an email. Booking and cancelling never wait for it. */
function alertHost(event, booking, ride) {
    var _a;
    const hostEmail = ((ride === null || ride === void 0 ? void 0 : ride.hostEmail) || ((_a = findPoolingProfile(booking.hostUserId, '')) === null || _a === void 0 ? void 0 : _a.email) || '').trim();
    // Booking and cancelling over and over must not flood the host.
    const key = `${booking.rideId}:${booking.passengerUserId}`;
    const sent = hostEmailCounts.get(key) || 0;
    if (sent >= MAX_HOST_EMAILS_PER_RIDER)
        return;
    if (hostEmailCounts.size > 5000)
        hostEmailCounts.clear();
    hostEmailCounts.set(key, sent + 1);
    const seats = `${booking.seatsBooked} ${booking.seatsBooked === 1 ? 'seat' : 'seats'}`;
    const email = () => { var _a; return (0, email_1.sendHostBookingEmail)({
        toEmail: hostEmail,
        event,
        passengerName: booking.passengerName,
        passengerPhone: booking.passengerPhone,
        seats: booking.seatsBooked,
        pickup: booking.pickupLocation || booking.from,
        drop: booking.dropLocation || booking.to,
        date: booking.date,
        time: booking.time,
        amount: booking.totalAmount,
        seatsLeft: (_a = ride === null || ride === void 0 ? void 0 : ride.availableSeats) !== null && _a !== void 0 ? _a : 0,
    }); };
    void (0, push_1.pushToUser)({ userId: booking.hostUserId, email: hostEmail }, {
        title: event === 'booked' ? 'New booking on your ride' : 'Booking cancelled',
        body: `${booking.passengerName || 'A student'} ${event === 'booked' ? 'booked' : 'cancelled'} ${seats}\n${shortPlace(booking.from)} to ${shortPlace(booking.to)}, ${(0, email_1.formatTripTime)(booking.date, booking.time)}`,
        path: '/pooling/dashboard?tab=bookings',
        tag: `booking-${booking.rideId}-${booking.passengerUserId}`,
    }).then((pushed) => __awaiter(this, void 0, void 0, function* () {
        if (pushed)
            return;
        if (hostEmail)
            yield email();
        else
            console.warn(`[Pooling] No way to reach the host of ${booking.rideId}`);
    })).catch(err => console.error('[Pooling] Host alert failed:', (err === null || err === void 0 ? void 0 : err.message) || err));
}
/** Tells every student waiting for a trip that this new ride covers: a notification in the Android app, otherwise an email. */
function notifyRideAlerts(ride) {
    return __awaiter(this, void 0, void 0, function* () {
        yield refreshPoolingStore();
        const today = todayInIndia();
        const matches = [];
        let changed = false;
        for (const [id, alert] of poolingAlerts) {
            if (alert.date < today) {
                poolingAlerts.delete(id);
                changed = true;
                continue;
            }
            if (alert.date !== ride.date ||
                alert.notifiedRideIds.includes(ride.id) ||
                ownsUser(ride.hostUserId, ride.hostEmail, alert.userId, alert.email) ||
                isAccountTerminated(alert.email) ||
                isBlockedBetween({ userId: ride.hostUserId, email: ride.hostEmail }, alert) ||
                matchRideToTrip(ride, alert) === null)
                continue;
            const notifiedRideIds = [...alert.notifiedRideIds, ride.id];
            if (notifiedRideIds.length >= MAX_EMAILS_PER_ALERT)
                poolingAlerts.delete(id);
            else
                poolingAlerts.set(id, Object.assign(Object.assign({}, alert), { notifiedRideIds }));
            changed = true;
            matches.push(alert);
        }
        // Saved before sending, so a restart can never email the same student twice about one ride.
        if (changed) {
            lastRefresh = Date.now();
            yield savePoolingStore();
        }
        for (const alert of matches) {
            const current = exports.poolingRides.get(ride.id);
            if (!current || current.availableSeats <= 0)
                return;
            const fare = calculateHailerTripFare({
                ride: current,
                pickupLat: alert.fromLat,
                pickupLng: alert.fromLng,
                dropLat: alert.toLat,
                dropLng: alert.toLng,
            });
            const pushed = yield (0, push_1.pushToUser)(alert, {
                title: 'A ride for your trip is here',
                body: `${shortPlace(alert.from)} to ${shortPlace(alert.to)}, ${(0, email_1.formatTripTime)(ride.date, ride.time)}\n₹${fare.pricePerSeat} per seat`,
                path: `/pooling/ride/${encodeURIComponent(ride.id)}`,
                tag: `ride-${ride.id}`,
            });
            if (pushed)
                continue;
            yield Promise.race([
                (0, email_1.sendRideAlertEmail)({
                    toEmail: alert.email,
                    rideId: ride.id,
                    hostName: ride.hostName,
                    from: alert.from,
                    to: alert.to,
                    date: ride.date,
                    time: ride.time,
                    farePerSeat: fare.pricePerSeat,
                    seatsLeft: current.availableSeats,
                }).catch(err => console.error('[Pooling] Ride alert failed:', (err === null || err === void 0 ? void 0 : err.message) || err)),
                new Promise(resolve => setTimeout(resolve, 6000)), // one slow delivery must not hold up the others
            ]);
            yield new Promise(resolve => setTimeout(resolve, 600)); // stay under the mail service's rate limit
        }
    });
}
/** When each person last had a chat open, and when they were last emailed about it. */
const chatViewedAt = new Map();
const chatEmailedAt = new Map();
const CHAT_OPEN_MS = 10000;
const CHAT_EMAIL_GAP_MS = 30 * 60000;
const chatViewKey = (threadId, person) => `${threadId}|${(person.email || person.userId).trim().toLowerCase()}`;
/** Tells the other person about a new message, unless they are reading the chat right now. */
function notifyChatPeer(thread, ride, senderIsHost, text) {
    return __awaiter(this, void 0, void 0, function* () {
        const peer = chatPeer(thread, ride, senderIsHost);
        if (isAccountTerminated(peer.email))
            return;
        const key = chatViewKey(thread.id, peer);
        const now = Date.now();
        const viewedAt = chatViewedAt.get(key) || 0;
        if (now - viewedAt < CHAT_OPEN_MS)
            return;
        const booking = findConfirmedBookingForChat(ride.id, thread.passengerUserId, thread.passengerEmail);
        const senderName = (senderIsHost ? ride.hostName : (booking === null || booking === void 0 ? void 0 : booking.passengerName) || thread.passengerName) || 'Your ride partner';
        const path = senderIsHost
            ? `/chat?rideId=${encodeURIComponent(ride.id)}`
            : `/pooling/dashboard?tab=chat&rideId=${encodeURIComponent(ride.id)}&participantId=${encodeURIComponent(thread.passengerUserId)}`;
        if (yield (0, push_1.pushToUser)(peer, { title: senderName, body: text.slice(0, 160), path, tag: `chat-${thread.id}` }))
            return;
        // One email covers a run of messages: the next waits until they open the chat, or half an hour.
        const emailedAt = chatEmailedAt.get(key) || 0;
        if (!peer.email || (viewedAt <= emailedAt && now - emailedAt < CHAT_EMAIL_GAP_MS))
            return;
        if (chatEmailedAt.size > 5000)
            chatEmailedAt.clear();
        chatEmailedAt.set(key, now);
        yield (0, email_1.sendChatMessageEmail)({
            toEmail: peer.email, senderName, text, from: ride.from, to: ride.to, date: ride.date, time: ride.time, path,
        });
    });
}
// GET /api/pooling/push/key: the public key the Android app needs to receive notifications
router.get('/push/key', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!getUserContext(req).userEmail)
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    try {
        return res.json({ success: true, key: yield (0, push_1.getPushPublicKey)() });
    }
    catch (_a) {
        return res.status(503).json({ success: false, message: 'Notifications are not available right now.' });
    }
}));
// POST /api/pooling/push/subscribe
router.post('/push/subscribe', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { userId, userEmail } = getUserContext(req);
    if (!userEmail)
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    try {
        if (!(yield (0, push_1.savePushSubscription)(userId, userEmail, (_a = req.body) === null || _a === void 0 ? void 0 : _a.subscription))) {
            return res.status(400).json({ success: false, message: 'This phone cannot receive notifications.' });
        }
        return res.json({ success: true });
    }
    catch (_b) {
        return res.status(503).json({ success: false, message: 'Could not turn on notifications. Please try again.' });
    }
}));
// POST /api/pooling/push/unsubscribe: works after signing out, because only that phone knows its own address
router.post('/push/unsubscribe', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const endpoint = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.endpoint) || '').slice(0, 1000);
    if (endpoint)
        yield (0, push_1.removePushSubscription)(endpoint).catch(() => { });
    return res.json({ success: true });
}));
const toOwnAlert = ({ id, from, to, date }) => ({ id, from, to, date });
// GET /api/pooling/alerts
router.get('/alerts', dealer_routes_1.authenticateDealerUser, (req, res) => {
    const { userId, userEmail } = getUserContext(req);
    if (!userEmail)
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    const today = todayInIndia();
    const alerts = Array.from(poolingAlerts.values())
        .filter(alert => alert.date >= today && ownsUser(alert.userId, alert.email, userId, userEmail))
        .map(toOwnAlert);
    return res.json({ success: true, alerts });
});
// POST /api/pooling/alerts: email me when someone posts a ride for this trip
router.post('/alerts', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    const { userId, userEmail } = getUserContext(req);
    if (!userEmail)
        return res.status(401).json({ success: false, message: 'Sign in to get ride alerts.' });
    const from = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.from) || '').trim().slice(0, 200);
    const to = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.to) || '').trim().slice(0, 200);
    const date = String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.date) || '').slice(0, 10);
    if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date < todayInIndia()) {
        return res.status(400).json({ success: false, message: 'Choose where from, where to and a date from today.' });
    }
    const mine = Array.from(poolingAlerts.values())
        .filter(alert => alert.date >= todayInIndia() && ownsUser(alert.userId, alert.email, userId, userEmail));
    const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const existing = mine.find(alert => alert.date === date && same(alert.from, from) && same(alert.to, to));
    if (existing)
        return res.json({ success: true, alert: toOwnAlert(existing) });
    if (mine.length >= MAX_ALERTS_PER_USER) {
        return res.status(409).json({ success: false, message: `You can have up to ${MAX_ALERTS_PER_USER} ride alerts. Turn one off first.` });
    }
    let fromLat = (0, poolingFare_1.parseCoordinate)((_d = req.body) === null || _d === void 0 ? void 0 : _d.fromLat, 90);
    let fromLng = (0, poolingFare_1.parseCoordinate)((_e = req.body) === null || _e === void 0 ? void 0 : _e.fromLng, 180);
    let toLat = (0, poolingFare_1.parseCoordinate)((_f = req.body) === null || _f === void 0 ? void 0 : _f.toLat, 90);
    let toLng = (0, poolingFare_1.parseCoordinate)((_g = req.body) === null || _g === void 0 ? void 0 : _g.toLng, 180);
    const [foundFrom, foundTo] = yield Promise.all([
        fromLat === undefined || fromLng === undefined ? resolvePlaceCoords(from) : null,
        toLat === undefined || toLng === undefined ? resolvePlaceCoords(to) : null,
    ]);
    if (foundFrom)
        ({ lat: fromLat, lng: fromLng } = foundFrom);
    if (foundTo)
        ({ lat: toLat, lng: toLng } = foundTo);
    const alert = Object.assign(Object.assign(Object.assign({ id: `alert-${(0, node_crypto_1.randomUUID)()}`, userId: userId || userEmail, email: userEmail, from,
        to }, (fromLat !== undefined && fromLng !== undefined ? { fromLat, fromLng } : {})), (toLat !== undefined && toLng !== undefined ? { toLat, toLng } : {})), { date, notifiedRideIds: [], createdAt: new Date().toISOString() });
    poolingAlerts.set(alert.id, alert);
    lastRefresh = Date.now();
    try {
        yield savePoolingStore();
    }
    catch (_h) {
        poolingAlerts.delete(alert.id);
        return res.status(503).json({ success: false, message: 'Could not save your alert. Please try again.' });
    }
    return res.json({ success: true, alert: toOwnAlert(alert) });
}));
// DELETE /api/pooling/alerts/:id
router.delete('/alerts/:id', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    const alert = poolingAlerts.get(String(req.params.id));
    if (!alert || !ownsUser(alert.userId, alert.email, userId, userEmail)) {
        return res.status(404).json({ success: false, message: 'Alert not found.' });
    }
    poolingAlerts.delete(alert.id);
    lastRefresh = Date.now();
    try {
        yield savePoolingStore();
    }
    catch (_a) {
        poolingAlerts.set(alert.id, alert);
        return res.status(503).json({ success: false, message: 'Could not turn off your alert. Please try again.' });
    }
    return res.json({ success: true });
}));
// GET /api/pooling/rides/search
router.get('/rides/search', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    yield syncPoolingRidesFromDb(req.query.refresh === '1');
    pruneExpiredUnbookedRides();
    const { from = '', to = '', date = '', fromLat, fromLng, toLat, toLng, radiusKm: radiusKmRaw, } = req.query;
    const qFrom = String(from).trim();
    const qTo = String(to).trim();
    const qDate = String(date).slice(0, 10).trim();
    const radiusNum = Number(radiusKmRaw);
    const radiusKm = Number.isFinite(radiusNum) && radiusNum >= 1 && radiusNum <= 50 ? radiusNum : DEFAULT_POOL_RADIUS_KM;
    let parsedFromLat = fromLat !== undefined && fromLat !== '' ? Number(fromLat) : undefined;
    let parsedFromLng = fromLng !== undefined && fromLng !== '' ? Number(fromLng) : undefined;
    let parsedToLat = toLat !== undefined && toLat !== '' ? Number(toLat) : undefined;
    let parsedToLng = toLng !== undefined && toLng !== '' ? Number(toLng) : undefined;
    if ((qFrom && (!Number.isFinite(parsedFromLat) || !Number.isFinite(parsedFromLng))) ||
        (qTo && (!Number.isFinite(parsedToLat) || !Number.isFinite(parsedToLng)))) {
        const geoRace = (place) => Promise.race([
            resolvePlaceCoords(place),
            new Promise(resolve => setTimeout(() => resolve(null), 150)),
        ]);
        const [geoFrom, geoTo] = yield Promise.all([
            qFrom && (!Number.isFinite(parsedFromLat) || !Number.isFinite(parsedFromLng))
                ? geoRace(qFrom)
                : Promise.resolve(null),
            qTo && (!Number.isFinite(parsedToLat) || !Number.isFinite(parsedToLng))
                ? geoRace(qTo)
                : Promise.resolve(null),
        ]);
        if (geoFrom) {
            parsedFromLat = geoFrom.lat;
            parsedFromLng = geoFrom.lng;
        }
        if (geoTo) {
            parsedToLat = geoTo.lat;
            parsedToLng = geoTo.lng;
        }
    }
    const nowMs = Date.now();
    const candidates = Array.from(exports.poolingRides.values()).filter(ride => {
        if (ride.status !== 'ACTIVE' || ride.availableSeats <= 0)
            return false;
        if (isPoolingRideExpired(ride, nowMs))
            return false;
        if (qDate && ride.date !== qDate)
            return false;
        return true;
    });
    // Never block search responses waiting on external geocoders for stored rides missing coords; backfill asynchronously
    const ridesMissingCoords = candidates.filter(ride => (qFrom && (!Number.isFinite(ride.fromLat) || !Number.isFinite(ride.fromLng))) ||
        (qTo && (!Number.isFinite(ride.toLat) || !Number.isFinite(ride.toLng))));
    if (ridesMissingCoords.length > 0) {
        void Promise.all(ridesMissingCoords.slice(0, 6).map((ride) => __awaiter(void 0, void 0, void 0, function* () {
            if (qFrom && (!Number.isFinite(ride.fromLat) || !Number.isFinite(ride.fromLng))) {
                const gf = yield resolvePlaceCoords(ride.from);
                if (gf) {
                    ride.fromLat = gf.lat;
                    ride.fromLng = gf.lng;
                }
            }
            if (qTo && (!Number.isFinite(ride.toLat) || !Number.isFinite(ride.toLng))) {
                const gt = yield resolvePlaceCoords(ride.to);
                if (gt) {
                    ride.toLat = gt.lat;
                    ride.toLng = gt.lng;
                }
            }
        })));
    }
    const rides = candidates
        .map(ride => {
        const totalDistanceKm = matchRideToTrip(ride, {
            from: qFrom,
            to: qTo,
            fromLat: parsedFromLat,
            fromLng: parsedFromLng,
            toLat: parsedToLat,
            toLng: parsedToLng,
        }, radiusKm);
        if (totalDistanceKm !== null) {
            return { ride, totalDistanceKm };
        }
        return null;
    })
        .filter((entry) => entry !== null)
        .sort((a, b) => a.totalDistanceKm - b.totalDistanceKm ||
        a.ride.date.localeCompare(b.ride.date) ||
        new Date(b.ride.createdAt).getTime() - new Date(a.ride.createdAt).getTime())
        .map(entry => {
        const r = entry.ride;
        const fareCalc = calculateHailerTripFare({
            ride: r,
            pickupLat: parsedFromLat,
            pickupLng: parsedFromLng,
            dropLat: parsedToLat,
            dropLng: parsedToLng,
        });
        return Object.assign(Object.assign({}, toPublicRide(r)), { pricePerSeat: fareCalc.pricePerSeat, mileageKmpl: fareCalc.mileageKmpl, fuelPricePerLitre: fareCalc.fuelPricePerLitre });
    });
    return res.json({ success: true, rides });
}));
// GET /api/pooling/rides/:id (Public share lookup by QR / link)
router.get('/rides/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const rideId = String(req.params.id || '').trim();
    if (!rideId) {
        return res.status(400).json({ success: false, message: 'Ride ID is required.' });
    }
    pruneExpiredUnbookedRides();
    let ride = exports.poolingRides.get(rideId);
    if (!ride) {
        yield syncPoolingRidesFromDb(true);
        ride = exports.poolingRides.get(rideId);
    }
    if (!ride || ride.status !== 'ACTIVE' || isPoolingRideExpired(ride)) {
        return res.status(404).json({ success: false, message: 'Pooling ride not found or has departed.' });
    }
    return res.json({
        success: true,
        ride: Object.assign(Object.assign({}, toPublicRide(ride)), { pricePerSeat: calculateHailerTripFare({ ride }).pricePerSeat }),
    });
}));
// POST /api/pooling/rides/:id/book
router.post('/rides/:id/book', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in to book a pooling seat.' });
    }
    const rideId = String(req.params.id);
    const rawSeats = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.seats) === undefined ? 1 : Number(req.body.seats);
    if (!Number.isInteger(rawSeats) || rawSeats < 1 || rawSeats > 6) {
        return res.status(400).json({ success: false, message: 'Seats requested must be a whole number between 1 and 6.' });
    }
    const seatsRequested = rawSeats;
    if (lastRefresh === 0)
        yield refreshPoolingStore(true); // blocks must be loaded before a seat is given
    const passengerName = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.passengerName) || (userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student').trim();
    const bodyPassengerPhone = String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.passengerPhone) || '').trim();
    const passengerPhone = bodyPassengerPhone || (yield resolveUserPhone(userId, userEmail, ''));
    const bodyUniEmail = String(((_d = req.body) === null || _d === void 0 ? void 0 : _d.passengerUniversityEmail) || '').trim().toLowerCase();
    if (bodyUniEmail && !isValidEmailFormat(bodyUniEmail)) {
        return res.status(400).json({ success: false, message: 'Enter university mail id.' });
    }
    const existingStudent = resolveUserStudentDetails(userId, userEmail);
    const passengerUniversityEmail = (isValidEmailFormat(bodyUniEmail) ? bodyUniEmail : '') ||
        existingStudent.universityEmail ||
        resolveUserUniversityEmail(userId, userEmail, '');
    const passengerCollegeName = String(((_e = req.body) === null || _e === void 0 ? void 0 : _e.passengerCollegeName) || '').trim() || existingStudent.collegeName;
    const passengerCollegeIdFrontUrl = String(((_f = req.body) === null || _f === void 0 ? void 0 : _f.passengerCollegeIdFrontUrl) || '').trim() || existingStudent.collegeIdFrontUrl;
    const passengerCollegeIdBackUrl = String(((_g = req.body) === null || _g === void 0 ? void 0 : _g.passengerCollegeIdBackUrl) || '').trim() || existingStudent.collegeIdBackUrl;
    if (!passengerUniversityEmail) {
        return res.status(400).json({ success: false, message: 'Enter university mail id.' });
    }
    if (!passengerCollegeName || !passengerCollegeIdFrontUrl || !passengerCollegeIdBackUrl) {
        return res.status(400).json({
            success: false,
            message: 'College name and College ID card (front & back) are required.',
        });
    }
    const pickupLocation = String(((_h = req.body) === null || _h === void 0 ? void 0 : _h.pickupLocation) || '').trim();
    const pickupLat = (0, poolingFare_1.parseCoordinate)((_j = req.body) === null || _j === void 0 ? void 0 : _j.pickupLat, 90);
    const pickupLng = (0, poolingFare_1.parseCoordinate)((_k = req.body) === null || _k === void 0 ? void 0 : _k.pickupLng, 180);
    const dropLocation = String(((_l = req.body) === null || _l === void 0 ? void 0 : _l.dropLocation) || '').trim();
    const dropLat = (0, poolingFare_1.parseCoordinate)((_m = req.body) === null || _m === void 0 ? void 0 : _m.dropLat, 90);
    const dropLng = (0, poolingFare_1.parseCoordinate)((_o = req.body) === null || _o === void 0 ? void 0 : _o.dropLng, 180);
    const bookingId = `pbook-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const bookingReference = `ABP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const decide = (currentRide) => {
        if (!currentRide || currentRide.status !== 'ACTIVE') {
            return { error: 'Ride is no longer available.' };
        }
        if (isPoolingRideExpired(currentRide)) {
            return { error: 'This ride has already departed.' };
        }
        if (ownsUser(currentRide.hostUserId, currentRide.hostEmail, userId, userEmail)) {
            return { error: 'You cannot book a seat on your own ride.' };
        }
        if (isBlockedBetween({ userId, email: userEmail }, { userId: currentRide.hostUserId, email: currentRide.hostEmail })) {
            return { error: 'You cannot book this ride. Please choose another one.' };
        }
        if (currentRide.availableSeats < seatsRequested) {
            return { error: `Only ${currentRide.availableSeats} seat(s) left on this ride.` };
        }
        const updatedRide = Object.assign(Object.assign({}, currentRide), { availableSeats: currentRide.availableSeats - seatsRequested, pricePerSeat: calculateHailerTripFare({ ride: currentRide }).pricePerSeat, updatedAt: new Date().toISOString() });
        const fareCalc = calculateHailerTripFare({
            ride: currentRide,
            pickupLat,
            pickupLng,
            dropLat,
            dropLng,
        });
        if (fareCalc.distanceKm === undefined) {
            return { error: 'We could not measure this trip. Set your pickup and drop on the map and try again.' };
        }
        const hostProfile = findPoolingProfile(currentRide.hostUserId, currentRide.hostEmail || '');
        const booking = Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({ id: bookingId, bookingReference, rideId: currentRide.id, hostUserId: currentRide.hostUserId, hostName: currentRide.hostName, hostPhone: (hostProfile === null || hostProfile === void 0 ? void 0 : hostProfile.phone) || currentRide.hostPhone }, ((hostProfile === null || hostProfile === void 0 ? void 0 : hostProfile.upiId) ? { hostUpiId: hostProfile.upiId } : {})), { passengerUserId: userId || userEmail, passengerName, passengerEmail: userEmail }), (passengerUniversityEmail ? { passengerUniversityEmail } : {})), (passengerCollegeName ? { passengerCollegeName } : {})), (passengerCollegeIdFrontUrl ? { passengerCollegeIdFrontUrl } : {})), (passengerCollegeIdBackUrl ? { passengerCollegeIdBackUrl } : {})), { passengerPhone, seatsBooked: seatsRequested, pricePerSeat: fareCalc.pricePerSeat, totalAmount: seatsRequested * fareCalc.pricePerSeat }), (fareCalc.distanceKm !== undefined ? { distanceKm: fareCalc.distanceKm } : {})), { from: currentRide.from, to: currentRide.to, date: currentRide.date, time: currentRide.time, collegeName: currentRide.collegeName, vehicleType: currentRide.vehicleType }), (currentRide.vehicleManufacturer ? { vehicleManufacturer: currentRide.vehicleManufacturer } : {})), (currentRide.vehicleModel ? { vehicleModel: currentRide.vehicleModel } : {})), (currentRide.rcNumber ? { rcNumber: currentRide.rcNumber } : {})), (currentRide.fromLat !== undefined ? { fromLat: currentRide.fromLat } : {})), (currentRide.fromLng !== undefined ? { fromLng: currentRide.fromLng } : {})), (currentRide.toLat !== undefined ? { toLat: currentRide.toLat } : {})), (currentRide.toLng !== undefined ? { toLng: currentRide.toLng } : {})), (pickupLocation ? { pickupLocation } : {})), (pickupLat !== undefined ? { pickupLat } : {})), (pickupLng !== undefined ? { pickupLng } : {})), (dropLocation ? { dropLocation } : {})), (dropLat !== undefined ? { dropLat } : {})), (dropLng !== undefined ? { dropLng } : {})), { status: 'CONFIRMED', createdAt: new Date().toISOString() });
        return { ride: updatedRide, booking };
    };
    try {
        const result = marketplaceRecords_1.usesMarketplaceDatabase
            ? yield (0, marketplaceRecords_1.reservePoolingRideSeats)(rideId, bookingId, decide)
            : decide(exports.poolingRides.get(rideId));
        if (result.error || !result.ride || !result.booking) {
            return res.status(409).json({ success: false, message: result.error || 'Could not complete seat booking.' });
        }
        exports.poolingRides.set(rideId, result.ride);
        poolingBookings.set(result.booking.id, result.booking);
        version++;
        lastRidesRefresh = Date.now();
        if (marketplaceRecords_1.usesMarketplaceDatabase) {
            const rideRec = { scope: 'pooling_ride', id: rideId, data: result.ride };
            const bookRec = { scope: 'pooling_booking', id: result.booking.id, data: result.booking };
            persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(result.ride) });
            persisted.set(recordKey(bookRec), { record: bookRec, json: JSON.stringify(result.booking) });
        }
        const { booking: newBooking, ride: bookedRide } = result;
        // Return immediately after atomic seat lock + DB commit; run profile/cache sync asynchronously
        setImmediate(() => {
            alertHost('booked', newBooking, bookedRide);
            // This student has a ride now, so stop waiting for others on that day.
            for (const [id, alert] of poolingAlerts) {
                if (alert.date === newBooking.date && ownsUser(alert.userId, alert.email, userId, userEmail))
                    poolingAlerts.delete(id);
            }
            if (bodyPassengerPhone) {
                void syncUserPhoneAcrossPooling(userId, userEmail, bodyPassengerPhone).catch(() => { });
            }
            if (passengerUniversityEmail) {
                syncUserUniversityEmail(userId, userEmail, passengerUniversityEmail);
            }
            if (passengerCollegeName || passengerCollegeIdFrontUrl || passengerCollegeIdBackUrl || passengerUniversityEmail) {
                syncUserStudentDetails(userId, userEmail, {
                    collegeName: passengerCollegeName,
                    collegeIdFrontUrl: passengerCollegeIdFrontUrl,
                    collegeIdBackUrl: passengerCollegeIdBackUrl,
                    universityEmail: passengerUniversityEmail,
                });
            }
            if (userEmail && (bodyPassengerPhone || passengerUniversityEmail)) {
                (0, auth_controller_1.saveUserToStore)(userId || userEmail, userEmail, passengerName, bodyPassengerPhone || undefined, passengerUniversityEmail || undefined);
            }
            void savePoolingStore().catch(() => { });
        });
        return res.json({ success: true, booking: result.booking, ride: toPublicRide(result.ride) });
    }
    catch (err) {
        return res.status(503).json({ success: false, message: (err === null || err === void 0 ? void 0 : err.message) || 'Could not reserve seat. Please try again.' });
    }
}));
function findConfirmedBookingForChat(rideId, passengerUserId, passengerEmail) {
    return Array.from(poolingBookings.values()).find(b => {
        if (b.rideId !== rideId || b.status !== 'CONFIRMED')
            return false;
        if (!passengerUserId && !passengerEmail)
            return true;
        return ownsUser(b.passengerUserId, b.passengerEmail, passengerUserId || '', passengerEmail || '');
    });
}
function buildPoolingChatThread(id, ride, passengerUserId, passengerEmail, passengerName) {
    return Object.assign(Object.assign({ id, rideId: ride.id, rideFrom: ride.from, rideTo: ride.to, rideDate: ride.date, rideTime: ride.time, vehicleType: ride.vehicleType }, (ride.rcNumber ? { rcNumber: ride.rcNumber } : {})), { pricePerSeat: ride.pricePerSeat, hostUserId: ride.hostUserId, hostName: ride.hostName, hostCollege: ride.collegeName, passengerUserId,
        passengerEmail,
        passengerName, messages: [], updatedAt: new Date().toISOString() });
}
// GET /api/pooling/bookings (Host view)
router.get('/bookings', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const myRideIds = new Set(Array.from(exports.poolingRides.values())
        .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail))
        .map(r => r.id));
    const filtered = Array.from(poolingBookings.values())
        .filter(b => myRideIds.has(b.rideId) || b.hostUserId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const bookings = yield Promise.all(filtered.map((b) => __awaiter(void 0, void 0, void 0, function* () {
        const ride = exports.poolingRides.get(b.rideId);
        const passengerPhone = yield resolveUserPhone(b.passengerUserId, b.passengerEmail, b.passengerPhone, b.passengerName);
        return Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, toHostBooking(b)), (passengerPhone ? { passengerPhone } : {})), (!b.rcNumber && (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? { rcNumber: ride.rcNumber } : {})), (!b.vehicleManufacturer && (ride === null || ride === void 0 ? void 0 : ride.vehicleManufacturer) ? { vehicleManufacturer: ride.vehicleManufacturer } : {})), (!b.vehicleModel && (ride === null || ride === void 0 ? void 0 : ride.vehicleModel) ? { vehicleModel: ride.vehicleModel } : {}));
    })));
    return res.json({ success: true, bookings });
}));
// GET /api/pooling/customer-bookings (Passenger view)
router.get('/customer-bookings', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const filtered = Array.from(poolingBookings.values())
        .filter(b => ownsUser(b.passengerUserId, b.passengerEmail, userId, userEmail))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const bookings = yield Promise.all(filtered.map((b) => __awaiter(void 0, void 0, void 0, function* () {
        const ride = exports.poolingRides.get(b.rideId);
        const hp = findPoolingProfile(b.hostUserId, (ride === null || ride === void 0 ? void 0 : ride.hostEmail) || '');
        const hostPhone = yield resolveUserPhone(b.hostUserId, (ride === null || ride === void 0 ? void 0 : ride.hostEmail) || (hp === null || hp === void 0 ? void 0 : hp.email) || '', b.hostPhone || (ride === null || ride === void 0 ? void 0 : ride.hostPhone) || (hp === null || hp === void 0 ? void 0 : hp.phone), b.hostName || (ride === null || ride === void 0 ? void 0 : ride.hostName));
        return Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, b), (hostPhone ? { hostPhone } : {})), (!b.hostUpiId && (hp === null || hp === void 0 ? void 0 : hp.upiId) ? { hostUpiId: hp.upiId } : {})), (!b.rcNumber && (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? { rcNumber: ride.rcNumber } : {})), (!b.vehicleManufacturer && (ride === null || ride === void 0 ? void 0 : ride.vehicleManufacturer) ? { vehicleManufacturer: ride.vehicleManufacturer } : {})), (!b.vehicleModel && (ride === null || ride === void 0 ? void 0 : ride.vehicleModel) ? { vehicleModel: ride.vehicleModel } : {}));
    })));
    return res.json({ success: true, bookings });
}));
// POST /api/pooling/bookings/:id/cancel (Passenger cancels within 1 hour of booking)
router.post('/bookings/:id/cancel', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in to cancel a booking.' });
    }
    const bookingId = String(req.params.id || '').trim();
    if (!bookingId) {
        return res.status(400).json({ success: false, message: 'Booking ID is required.' });
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const decide = (booking, ride) => {
        if (!booking) {
            return { status: 404, error: 'Booking not found.' };
        }
        if (!ownsUser(booking.passengerUserId, booking.passengerEmail, userId, userEmail)) {
            return { status: 403, error: 'You can only cancel your own booking.' };
        }
        if (booking.status === 'CANCELLED') {
            return { status: 409, error: 'This booking has already been cancelled.' };
        }
        if (isPoolingRideExpired({ date: booking.date, time: booking.time }, nowMs)) {
            return { status: 409, error: 'This ride has already departed and can no longer be cancelled.' };
        }
        const createdMs = Date.parse(booking.createdAt);
        if (!Number.isFinite(createdMs) || nowMs - createdMs > POOLING_CANCEL_WINDOW_MS) {
            return { status: 403, error: 'Pool bookings can only be cancelled within 1 hour of booking.' };
        }
        const updatedBooking = Object.assign(Object.assign({}, booking), { status: 'CANCELLED', cancelledAt: nowIso });
        const updatedRide = ride
            ? Object.assign(Object.assign({}, ride), { availableSeats: Math.min(ride.totalSeats, ride.availableSeats + booking.seatsBooked), updatedAt: nowIso }) : undefined;
        return { booking: updatedBooking, ride: updatedRide };
    };
    try {
        const knownRideId = (_a = poolingBookings.get(bookingId)) === null || _a === void 0 ? void 0 : _a.rideId;
        const result = marketplaceRecords_1.usesMarketplaceDatabase
            ? yield (0, marketplaceRecords_1.cancelPoolingBookingRecord)(bookingId, knownRideId, decide)
            : (() => {
                const b = poolingBookings.get(bookingId);
                return decide(b, b ? exports.poolingRides.get(b.rideId) : undefined);
            })();
        if (result.error || !result.booking) {
            return res.status(result.status || 409).json({
                success: false,
                message: result.error || 'Could not cancel booking.',
            });
        }
        poolingBookings.set(bookingId, result.booking);
        if (result.ride) {
            exports.poolingRides.set(result.ride.id, result.ride);
        }
        version++;
        const ts = Date.now();
        lastRefresh = ts;
        lastRidesRefresh = ts;
        if (marketplaceRecords_1.usesMarketplaceDatabase) {
            const bookRec = { scope: 'pooling_booking', id: bookingId, data: result.booking };
            persisted.set(recordKey(bookRec), { record: bookRec, json: JSON.stringify(result.booking) });
            if (result.ride) {
                const rideRec = { scope: 'pooling_ride', id: result.ride.id, data: result.ride };
                persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(result.ride) });
            }
            setImmediate(writeLocalStore);
        }
        else {
            writeLocalStore();
        }
        alertHost('cancelled', result.booking, result.ride);
        return res.json(Object.assign({ success: true, booking: result.booking }, (result.ride ? { ride: toPublicRide(result.ride) } : {})));
    }
    catch (err) {
        return res.status(503).json({
            success: false,
            message: (err === null || err === void 0 ? void 0 : err.message) || 'Could not cancel booking. Please try again.',
        });
    }
}));
// GET /api/pooling/chats (Only booked rides for current user — host or passenger)
router.get('/chats', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const threads = Array.from(poolingChats.values())
        .filter(t => {
        const ride = exports.poolingRides.get(t.rideId);
        const isHost = ownsUser(t.hostUserId, ride === null || ride === void 0 ? void 0 : ride.hostEmail, userId, userEmail);
        const isPassenger = ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail);
        if (!isHost && !isPassenger)
            return false;
        return Boolean(findConfirmedBookingForChat(t.rideId, t.passengerUserId, t.passengerEmail));
    })
        .map(t => {
        if (t.rcNumber)
            return t;
        const ride = exports.poolingRides.get(t.rideId);
        return (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? Object.assign(Object.assign({}, t), { rcNumber: ride.rcNumber }) : t;
    })
        .map(t => {
        const ride = exports.poolingRides.get(t.rideId);
        if (!ride)
            return t;
        const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
        return findBlock({ userId, email: userEmail }, chatPeer(t, ride, isHost)) ? Object.assign(Object.assign({}, t), { blockedByMe: true }) : t;
    })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    const openThreadId = String(req.query.open || '');
    if (openThreadId && threads.some(t => t.id === openThreadId)) {
        if (chatViewedAt.size > 5000)
            chatViewedAt.clear();
        chatViewedAt.set(chatViewKey(openThreadId, { userId, email: userEmail }), Date.now());
    }
    return res.json({ success: true, threads });
}));
// GET /api/pooling/chats/:rideId (Open or initialize thread strictly for a confirmed booked ride)
router.get('/chats/:rideId', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.rideId);
    let ride = exports.poolingRides.get(rideId);
    if (!ride) {
        yield refreshPoolingStore();
        ride = exports.poolingRides.get(rideId);
    }
    if (!ride) {
        return res.status(404).json({ success: false, message: 'Ride not found.' });
    }
    const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
    const participantIdParam = String(req.query.participantId || '').trim();
    let thread;
    if (isHost) {
        const bookingMatch = participantIdParam
            ? findConfirmedBookingForChat(rideId, participantIdParam, participantIdParam)
            : findConfirmedBookingForChat(rideId);
        if (!bookingMatch) {
            return res.status(403).json({ success: false, message: 'Chat is only available for booked rides.' });
        }
        const targetPassengerId = bookingMatch.passengerUserId || participantIdParam;
        thread = Array.from(poolingChats.values()).find(t => t.rideId === rideId &&
            ownsUser(t.passengerUserId, t.passengerEmail, targetPassengerId, bookingMatch.passengerEmail || ''));
        if (!thread) {
            thread = buildPoolingChatThread(`chat:${rideId}:${targetPassengerId}`, ride, targetPassengerId, bookingMatch.passengerEmail || '', bookingMatch.passengerName || 'Student');
            poolingChats.set(thread.id, thread);
            lastRefresh = Date.now();
            yield savePoolingStore();
        }
    }
    else {
        const bookingMatch = findConfirmedBookingForChat(rideId, userId, userEmail);
        if (!bookingMatch) {
            return res.status(403).json({ success: false, message: 'Book a seat on this ride to chat with the rider.' });
        }
        const passengerKey = bookingMatch.passengerUserId || userId || userEmail;
        const threadId = `chat:${rideId}:${passengerKey}`;
        thread =
            poolingChats.get(threadId) ||
                Array.from(poolingChats.values()).find(t => t.rideId === rideId && ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail));
        if (!thread) {
            thread = buildPoolingChatThread(threadId, ride, passengerKey, bookingMatch.passengerEmail || userEmail, String(req.query.name || bookingMatch.passengerName || (userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student').trim());
            poolingChats.set(thread.id, thread);
            lastRefresh = Date.now();
            yield savePoolingStore();
        }
    }
    return res.json({ success: true, thread: thread || null });
}));
/** Finds the chat for a booked ride, or starts it. Only the host and riders with a confirmed booking get one. */
function openChatFor(ride, userId, userEmail, body) {
    const rideId = ride.id;
    const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
    const participantId = String((body === null || body === void 0 ? void 0 : body.participantId) || '').trim();
    const threadIdQuery = String((body === null || body === void 0 ? void 0 : body.threadId) || '').trim();
    const senderName = String((body === null || body === void 0 ? void 0 : body.senderName) || (isHost ? ride.hostName : ((userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student'))).trim();
    let thread;
    if (isHost) {
        if (threadIdQuery && poolingChats.has(threadIdQuery)) {
            const candidate = poolingChats.get(threadIdQuery);
            if (candidate &&
                candidate.rideId === rideId &&
                findConfirmedBookingForChat(rideId, candidate.passengerUserId, candidate.passengerEmail)) {
                thread = candidate;
            }
        }
        if (!thread) {
            const bookingMatch = participantId
                ? findConfirmedBookingForChat(rideId, participantId, participantId)
                : findConfirmedBookingForChat(rideId);
            if (!bookingMatch) {
                return { error: 'Chat is only available for booked rides.' };
            }
            const targetPassengerId = bookingMatch.passengerUserId || participantId;
            thread = Array.from(poolingChats.values()).find(t => t.rideId === rideId &&
                ownsUser(t.passengerUserId, t.passengerEmail, targetPassengerId, bookingMatch.passengerEmail || ''));
            if (!thread) {
                thread = buildPoolingChatThread(`chat:${rideId}:${targetPassengerId}`, ride, targetPassengerId, bookingMatch.passengerEmail || '', bookingMatch.passengerName || 'Student');
            }
        }
    }
    else {
        const bookingMatch = findConfirmedBookingForChat(rideId, userId, userEmail);
        if (!bookingMatch) {
            return { error: 'Book a seat on this ride to chat with the rider.' };
        }
        const passengerKey = bookingMatch.passengerUserId || userId || userEmail;
        const id = `chat:${rideId}:${passengerKey}`;
        const candidate = threadIdQuery ? poolingChats.get(threadIdQuery) : undefined;
        thread =
            (candidate &&
                candidate.rideId === rideId &&
                ownsUser(candidate.passengerUserId, candidate.passengerEmail, userId, userEmail)
                ? candidate
                : undefined) ||
                poolingChats.get(id) ||
                Array.from(poolingChats.values()).find(t => t.rideId === rideId && ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail));
        if (!thread) {
            thread = buildPoolingChatThread(id, ride, passengerKey, bookingMatch.passengerEmail || userEmail, senderName);
        }
    }
    return { thread, isHost, senderName };
}
const chatPeer = (thread, ride, isHost) => isHost
    ? { userId: thread.passengerUserId, email: thread.passengerEmail, name: thread.passengerName }
    : { userId: ride.hostUserId, email: ride.hostEmail, name: ride.hostName };
// POST /api/pooling/chats/:rideId/messages
router.post('/chats/:rideId/messages', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.rideId);
    let ride = exports.poolingRides.get(rideId);
    if (!ride) {
        yield refreshPoolingStore();
        ride = exports.poolingRides.get(rideId);
    }
    if (!ride) {
        return res.status(404).json({ success: false, message: 'Ride not found.' });
    }
    const text = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.text) || '').trim().slice(0, 1000);
    if (!text) {
        return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }
    const opened = openChatFor(ride, userId, userEmail, req.body);
    if ('error' in opened)
        return res.status(403).json({ success: false, message: opened.error });
    const { thread, isHost, senderName } = opened;
    if (isBlockedBetween({ userId, email: userEmail }, chatPeer(thread, ride, isHost))) {
        return res.status(403).json({ success: false, message: 'You can no longer message this person.' });
    }
    const msg = {
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        senderUserId: userId || userEmail,
        senderEmail: userEmail,
        senderName,
        senderRole: isHost ? 'host' : 'passenger',
        text,
        createdAt: new Date().toISOString(),
    };
    thread.messages = [...thread.messages, msg].slice(-200);
    thread.updatedAt = msg.createdAt;
    poolingChats.set(thread.id, thread);
    lastRefresh = Date.now();
    yield savePoolingStore();
    void notifyChatPeer(thread, ride, isHost, text)
        .catch(err => console.error('[Pooling] Chat alert failed:', (err === null || err === void 0 ? void 0 : err.message) || err));
    return res.json({ success: true, message: msg, thread });
}));
function blockPeer(me, peer) {
    return __awaiter(this, void 0, void 0, function* () {
        if (findBlock(me, peer))
            return;
        const block = Object.assign(Object.assign(Object.assign(Object.assign({ id: `block-${(0, node_crypto_1.randomUUID)()}`, blockerUserId: me.userId }, (me.email ? { blockerEmail: me.email } : {})), { blockedUserId: peer.userId }), (peer.email ? { blockedEmail: peer.email } : {})), { createdAt: new Date().toISOString() });
        poolingBlocks.set(block.id, block);
    });
}
/** Loads the chat that a report or a block is about. */
function chatForSafetyAction(req, res) {
    return __awaiter(this, void 0, void 0, function* () {
        const { userId, userEmail } = getUserContext(req);
        if (!userId && !userEmail) {
            res.status(401).json({ success: false, message: 'Sign in required.' });
            return null;
        }
        const ride = exports.poolingRides.get(String(req.params.rideId));
        if (!ride) {
            res.status(404).json({ success: false, message: 'Ride not found.' });
            return null;
        }
        const opened = openChatFor(ride, userId, userEmail, req.body);
        if ('error' in opened) {
            res.status(403).json({ success: false, message: opened.error });
            return null;
        }
        poolingChats.set(opened.thread.id, opened.thread);
        return Object.assign(Object.assign({}, opened), { ride, me: { userId: userId || userEmail, email: userEmail }, peer: chatPeer(opened.thread, ride, opened.isHost) });
    });
}
function saveSafetyChange(res) {
    return __awaiter(this, void 0, void 0, function* () {
        lastRefresh = Date.now();
        try {
            yield savePoolingStore();
            return true;
        }
        catch (_a) {
            void refreshPoolingStore(true);
            res.status(503).json({ success: false, message: 'Could not save this. Please try again.' });
            return false;
        }
    });
}
// POST /api/pooling/chats/:rideId/block
router.post('/chats/:rideId/block', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const chat = yield chatForSafetyAction(req, res);
    if (!chat)
        return;
    yield blockPeer(chat.me, chat.peer);
    if (yield saveSafetyChange(res))
        res.json({ success: true, thread: Object.assign(Object.assign({}, chat.thread), { blockedByMe: true }) });
}));
// POST /api/pooling/chats/:rideId/unblock
router.post('/chats/:rideId/unblock', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const chat = yield chatForSafetyAction(req, res);
    if (!chat)
        return;
    for (const [id, block] of poolingBlocks)
        if (hasBlocked(block, chat.me, chat.peer))
            poolingBlocks.delete(id);
    if (yield saveSafetyChange(res))
        res.json({ success: true, thread: chat.thread });
}));
// POST /api/pooling/chats/:rideId/report
router.post('/chats/:rideId/report', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const chat = yield chatForSafetyAction(req, res);
    if (!chat)
        return;
    const reason = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.reason) || '');
    if (!Object.prototype.hasOwnProperty.call(REPORT_REASONS, reason)) {
        return res.status(400).json({ success: false, message: 'Choose what went wrong.' });
    }
    const { me, peer, ride, thread, isHost } = chat;
    const mine = Array.from(poolingReports.values()).filter(r => ownsUser(r.reporterUserId, r.reporterEmail, me.userId, me.email));
    const existing = mine.find(r => r.status === 'OPEN' && r.rideId === ride.id && ownsUser(r.reportedUserId, r.reportedEmail, peer.userId, (peer.email || '').toLowerCase()));
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    if (!existing && mine.filter(r => Date.parse(r.createdAt) > dayAgo).length >= 10) {
        return res.status(429).json({ success: false, message: 'You have sent many reports today. Please email contact@afterbrakes.in.' });
    }
    const note = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.note) || '').trim().slice(0, 500);
    const riderName = ((_c = findConfirmedBookingForChat(ride.id, thread.passengerUserId, thread.passengerEmail)) === null || _c === void 0 ? void 0 : _c.passengerName) || thread.passengerName;
    const report = Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({ id: (existing === null || existing === void 0 ? void 0 : existing.id) || `report-${(0, node_crypto_1.randomUUID)()}`, rideId: ride.id, reason }, (note || (existing === null || existing === void 0 ? void 0 : existing.note) ? { note: note || (existing === null || existing === void 0 ? void 0 : existing.note) } : {})), { reporterUserId: me.userId }), (me.email ? { reporterEmail: me.email } : {})), { reporterName: isHost ? ride.hostName : riderName, reportedUserId: peer.userId }), (peer.email ? { reportedEmail: peer.email } : {})), { reportedName: isHost ? riderName : ride.hostName, reportedRole: isHost ? 'passenger' : 'host', from: ride.from, to: ride.to, date: ride.date, time: ride.time, messages: thread.messages.slice(-30).map(({ senderName, senderRole, text, createdAt }) => ({ senderName, senderRole, text, createdAt })), status: 'OPEN', createdAt: (existing === null || existing === void 0 ? void 0 : existing.createdAt) || new Date().toISOString() });
    poolingReports.set(report.id, report);
    if (((_d = req.body) === null || _d === void 0 ? void 0 : _d.block) === true)
        yield blockPeer(me, peer);
    if (!(yield saveSafetyChange(res)))
        return;
    if (!existing) {
        void (0, email_1.sendChatReportEmail)({ reason: REPORT_REASONS[reason], date: ride.date, time: ride.time })
            .catch(err => console.error('[Pooling] Report email failed:', (err === null || err === void 0 ? void 0 : err.message) || err));
    }
    const blockedByMe = Boolean(findBlock(me, peer));
    return res.json({ success: true, thread: Object.assign(Object.assign({}, thread), (blockedByMe ? { blockedByMe } : {})) });
}));
function getAdminPoolingReports() {
    return __awaiter(this, void 0, void 0, function* () {
        yield refreshPoolingStore();
        return Array.from(poolingReports.values())
            .map(report => (Object.assign(Object.assign({}, report), { reasonLabel: REPORT_REASONS[report.reason] || report.reason, reportsAgainst: Array.from(poolingReports.values()).filter(other => ownsUser(other.reportedUserId, other.reportedEmail, report.reportedUserId, (report.reportedEmail || '').toLowerCase())).length })))
            .sort((a, b) => Number(b.status === 'OPEN') - Number(a.status === 'OPEN') || b.createdAt.localeCompare(a.createdAt));
    });
}
function resolvePoolingReport(id) {
    return __awaiter(this, void 0, void 0, function* () {
        yield refreshPoolingStore();
        const report = poolingReports.get(id);
        if (!report)
            return null;
        const resolved = Object.assign(Object.assign({}, report), { status: 'RESOLVED', resolvedAt: new Date().toISOString() });
        poolingReports.set(id, resolved);
        lastRefresh = Date.now();
        yield savePoolingStore();
        return resolved;
    });
}
function isAccountTerminated(email) {
    const clean = String(email || '').trim().toLowerCase();
    return Boolean(clean && terminatedEmails.has(clean));
}
function ensureTerminatedEmailsLoaded() {
    return __awaiter(this, void 0, void 0, function* () {
        yield refreshPoolingStore();
    });
}
function getAdminPoolingMembers() {
    return __awaiter(this, void 0, void 0, function* () {
        yield refreshPoolingStore();
        const rideCounts = new Map();
        for (const ride of exports.poolingRides.values()) {
            const emailKey = (ride.hostEmail || '').trim().toLowerCase();
            if (emailKey)
                rideCounts.set(emailKey, (rideCounts.get(emailKey) || 0) + 1);
            if (ride.hostUserId)
                rideCounts.set(ride.hostUserId, (rideCounts.get(ride.hostUserId) || 0) + 1);
        }
        return Array.from(poolingProfiles.values())
            .map(p => {
            var _a, _b;
            const emailKey = (p.email || '').trim().toLowerCase();
            const universityEmail = (p.universityEmail || resolveUserUniversityEmail(p.userId, p.email) || '').trim().toLowerCase();
            return Object.assign(Object.assign(Object.assign({}, p), (universityEmail ? { universityEmail } : {})), { ridesCount: (_b = (_a = (emailKey ? rideCounts.get(emailKey) : undefined)) !== null && _a !== void 0 ? _a : rideCounts.get(p.userId)) !== null && _b !== void 0 ? _b : 0 });
        })
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    });
}
function getAdminPoolingHailers() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        yield refreshPoolingStore();
        const byKey = new Map();
        const bookings = Array.from(poolingBookings.values()).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        for (const b of bookings) {
            const cleanEmail = (b.passengerEmail || '').trim().toLowerCase();
            const cleanUserId = isConcreteUserId(b.passengerUserId) ? (b.passengerUserId || '').trim() : '';
            const key = cleanEmail || cleanUserId || b.id;
            if (!key)
                continue;
            const existing = byKey.get(key);
            const createdTs = new Date(b.createdAt || 0).getTime() || 0;
            const isCancelled = b.status === 'CANCELLED';
            const resolvedUni = (b.passengerUniversityEmail && isValidEmailFormat(b.passengerUniversityEmail)
                ? b.passengerUniversityEmail.trim().toLowerCase()
                : '') || resolveUserUniversityEmail(cleanUserId, cleanEmail);
            const resolvedPhone = (b.passengerPhone || '').trim() ||
                (cleanEmail ? (_a = accountPhones.get(`email:${cleanEmail}`)) === null || _a === void 0 ? void 0 : _a.trim() : '') ||
                (cleanUserId ? (_b = accountPhones.get(`id:${cleanUserId}`)) === null || _b === void 0 ? void 0 : _b.trim() : '') ||
                '';
            if (!existing) {
                byKey.set(key, Object.assign(Object.assign(Object.assign({ id: `hailer-${key}`, userId: cleanUserId || b.passengerUserId, name: b.passengerName || 'Pool Hailer', email: cleanEmail }, (resolvedUni ? { universityEmail: resolvedUni } : {})), (resolvedPhone ? { phone: resolvedPhone } : {})), { bookingsCount: 1, confirmedCount: isCancelled ? 0 : 1, totalSeatsBooked: isCancelled ? 0 : Number(b.seatsBooked || 0), totalSpent: isCancelled ? 0 : Number(b.totalAmount || 0), lastRideFrom: b.pickupLocation || b.from, lastRideTo: b.dropLocation || b.to, lastBookingDate: b.date, createdAt: b.createdAt, latestTs: createdTs }));
            }
            else {
                existing.bookingsCount += 1;
                if (!isCancelled) {
                    existing.confirmedCount += 1;
                    existing.totalSeatsBooked += Number(b.seatsBooked || 0);
                    existing.totalSpent += Number(b.totalAmount || 0);
                }
                if (!existing.universityEmail && resolvedUni)
                    existing.universityEmail = resolvedUni;
                if (!existing.phone && resolvedPhone)
                    existing.phone = resolvedPhone;
                if (createdTs > existing.latestTs) {
                    existing.latestTs = createdTs;
                    existing.createdAt = b.createdAt;
                    existing.lastRideFrom = b.pickupLocation || b.from;
                    existing.lastRideTo = b.dropLocation || b.to;
                    existing.lastBookingDate = b.date;
                    if (b.passengerName)
                        existing.name = b.passengerName;
                }
            }
        }
        return Array.from(byKey.values())
            .sort((a, b) => b.latestTs - a.latestTs)
            .map((_a) => {
            var { latestTs: _ts } = _a, rest = __rest(_a, ["latestTs"]);
            return rest;
        });
    });
}
function terminatePoolingAccountByEmail(email, userId, profileId) {
    return __awaiter(this, void 0, void 0, function* () {
        yield purgePoolingUserInternal(userId, email, profileId, true);
    });
}
function purgePoolingUser(userId, email) {
    return __awaiter(this, void 0, void 0, function* () {
        yield purgePoolingUserInternal(userId, email, undefined, false);
    });
}
function purgePoolingUserInternal(userId_1, email_2, profileId_1) {
    return __awaiter(this, arguments, void 0, function* (userId, email, profileId, blockEmail = false) {
        var _a, _b, _c, _d;
        yield refreshPoolingStore(true);
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (blockEmail && cleanEmail) {
            terminatedEmails.add(cleanEmail);
        }
        for (const [k, p] of poolingProfiles.entries()) {
            if ((profileId && p.id === profileId) ||
                (cleanEmail && ((_a = p.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanEmail) ||
                (userId && p.userId === userId)) {
                poolingProfiles.delete(k);
            }
        }
        if (cleanEmail)
            accountStudentProfiles.delete(`email:${cleanEmail}`);
        if (userId)
            accountStudentProfiles.delete(`id:${userId}`);
        const purgedRideIds = new Set();
        for (const [k, r] of exports.poolingRides.entries()) {
            if ((cleanEmail && ((_b = r.hostEmail) === null || _b === void 0 ? void 0 : _b.trim().toLowerCase()) === cleanEmail) || (userId && r.hostUserId === userId)) {
                exports.poolingRides.delete(k);
                purgedRideIds.add(r.id);
            }
        }
        for (const [k, c] of poolingChats.entries()) {
            if (purgedRideIds.has(c.rideId) ||
                (cleanEmail && ((_c = c.passengerEmail) === null || _c === void 0 ? void 0 : _c.trim().toLowerCase()) === cleanEmail) ||
                (userId && (c.hostUserId === userId || c.passengerUserId === userId))) {
                poolingChats.delete(k);
            }
        }
        for (const [k, a] of poolingAlerts) {
            if ((cleanEmail && a.email === cleanEmail) || (userId && a.userId === userId))
                poolingAlerts.delete(k);
        }
        for (const [k, b] of poolingBookings.entries()) {
            if (purgedRideIds.has(b.rideId) ||
                (cleanEmail && ((_d = b.passengerEmail) === null || _d === void 0 ? void 0 : _d.trim().toLowerCase()) === cleanEmail) ||
                (userId && (b.hostUserId === userId || b.passengerUserId === userId))) {
                poolingBookings.delete(k);
            }
        }
        const isThem = (id, mail) => Boolean((cleanEmail && (mail === null || mail === void 0 ? void 0 : mail.trim().toLowerCase()) === cleanEmail) || (userId && id === userId));
        for (const [k, block] of poolingBlocks) {
            if (isThem(block.blockerUserId, block.blockerEmail))
                poolingBlocks.delete(k);
        }
        for (const [k, report] of poolingReports) {
            if (blockEmail && isThem(report.reportedUserId, report.reportedEmail) && report.status === 'OPEN') {
                poolingReports.set(k, Object.assign(Object.assign({}, report), { status: 'RESOLVED', resolvedAt: new Date().toISOString() }));
            }
            else if (!blockEmail && isThem(report.reporterUserId, report.reporterEmail)) {
                // Someone who deletes their account leaves no contact details behind in a report they made.
                const { reporterEmail: _email } = report, rest = __rest(report, ["reporterEmail"]);
                poolingReports.set(k, Object.assign(Object.assign({}, rest), { reporterUserId: '', reporterName: 'Deleted account' }));
            }
        }
        lastRefresh = Date.now();
        yield savePoolingStore();
        yield (0, push_1.removePushSubscriptionsFor)(userId, cleanEmail)
            .catch(err => console.error('[Push] Could not remove phones:', (err === null || err === void 0 ? void 0 : err.message) || err));
    });
}
exports.default = router;
