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
exports.refreshPoolingStore = refreshPoolingStore;
exports.isAccountTerminated = isAccountTerminated;
exports.ensureTerminatedEmailsLoaded = ensureTerminatedEmailsLoaded;
exports.getAdminPoolingMembers = getAdminPoolingMembers;
exports.terminatePoolingAccountByEmail = terminatePoolingAccountByEmail;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const dealer_routes_1 = require("./dealer.routes");
const marketplaceRecords_1 = require("../utils/marketplaceRecords");
const router = (0, express_1.Router)();
const poolingProfiles = new Map();
const poolingRides = new Map();
const poolingBookings = new Map();
const poolingChats = new Map();
const terminatedEmails = new Set();
const DATA_FILE = path_1.default.join(__dirname, '../../pooling_store.json');
function loadLocalStore() {
    try {
        if (fs_1.default.existsSync(DATA_FILE)) {
            const raw = JSON.parse(fs_1.default.readFileSync(DATA_FILE, 'utf8'));
            if (Array.isArray(raw.profiles))
                raw.profiles.forEach(([k, v]) => poolingProfiles.set(k, v));
            if (Array.isArray(raw.rides))
                raw.rides.forEach(([k, v]) => poolingRides.set(k, v));
            if (Array.isArray(raw.bookings))
                raw.bookings.forEach(([k, v]) => poolingBookings.set(k, v));
            if (Array.isArray(raw.chats))
                raw.chats.forEach(([k, v]) => poolingChats.set(k, v));
            if (Array.isArray(raw.terminatedEmails))
                raw.terminatedEmails.forEach((em) => {
                    if (typeof em === 'string' && em.trim())
                        terminatedEmails.add(em.trim().toLowerCase());
                });
        }
    }
    catch (err) {
        console.warn('[Pooling] Local store load notice:', err);
    }
}
loadLocalStore();
function writeLocalStore() {
    try {
        fs_1.default.writeFileSync(DATA_FILE, JSON.stringify({
            profiles: Array.from(poolingProfiles.entries()),
            rides: Array.from(poolingRides.entries()),
            bookings: Array.from(poolingBookings.entries()),
            chats: Array.from(poolingChats.entries()),
            terminatedEmails: Array.from(terminatedEmails.values()),
        }, null, 2));
    }
    catch (err) {
        console.warn('[Pooling] Local store write notice:', err);
    }
}
function currentPoolingRecords() {
    return [
        ...Array.from(poolingProfiles, ([id, data]) => ({ scope: 'pooling_profile', id, data })),
        ...Array.from(poolingRides, ([id, data]) => ({ scope: 'pooling_ride', id, data })),
        ...Array.from(poolingBookings, ([id, data]) => ({ scope: 'pooling_booking', id, data })),
        ...Array.from(poolingChats, ([id, data]) => ({ scope: 'pooling_chat', id, data })),
        ...Array.from(terminatedEmails, (email) => ({ scope: 'pooling_blocked', id: email, data: { email } })),
    ];
}
const recordKey = ({ scope, id }) => `${scope}:${id}`;
let persisted = new Map();
let lastRefresh = 0;
let version = 0;
let refreshPromise;
let writeQueue = Promise.resolve();
function refreshPoolingStore() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!marketplaceRecords_1.usesMarketplaceDatabase || Date.now() - lastRefresh < 1500)
            return;
        refreshPromise !== null && refreshPromise !== void 0 ? refreshPromise : (refreshPromise = (() => __awaiter(this, void 0, void 0, function* () {
            yield writeQueue;
            const rev = version;
            const records = yield Promise.race([
                (0, marketplaceRecords_1.readPoolingRecords)(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('DB refresh timeout')), 2500)),
            ]);
            if (rev !== version)
                return;
            poolingProfiles.clear();
            poolingRides.clear();
            poolingBookings.clear();
            poolingChats.clear();
            terminatedEmails.clear();
            for (const { scope, id, data } of records) {
                if (scope === 'pooling_profile')
                    poolingProfiles.set(id, data);
                if (scope === 'pooling_ride')
                    poolingRides.set(id, data);
                if (scope === 'pooling_booking')
                    poolingBookings.set(id, data);
                if (scope === 'pooling_chat')
                    poolingChats.set(id, data);
                if (scope === 'pooling_blocked')
                    terminatedEmails.add(String((data === null || data === void 0 ? void 0 : data.email) || id).trim().toLowerCase());
            }
            persisted = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
            lastRefresh = Date.now();
        }))()
            .catch((err) => {
            console.warn('[Pooling] Refresh PostgreSQL notice:', err === null || err === void 0 ? void 0 : err.message);
        })
            .finally(() => {
            refreshPromise = undefined;
        }));
        if (!lastRefresh)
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
router.use((_req, _res, next) => __awaiter(void 0, void 0, void 0, function* () {
    yield refreshPoolingStore();
    next();
}));
function getUserContext(req) {
    const userId = String(req.userId || '').trim();
    const userEmail = String(req.userEmail || '').trim().toLowerCase();
    return { userId, userEmail };
}
function findPoolingProfile(userId, userEmail) {
    var _a;
    if (userId && poolingProfiles.has(`pool-${userId}`)) {
        return poolingProfiles.get(`pool-${userId}`);
    }
    for (const profile of poolingProfiles.values()) {
        if ((userId && profile.userId === userId) || (userEmail && ((_a = profile.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === userEmail)) {
            return profile;
        }
    }
    return undefined;
}
function ownsUser(targetUserId, targetEmail, userId, userEmail) {
    return Boolean((userId && targetUserId === userId) || (userEmail && targetEmail && targetEmail.trim().toLowerCase() === userEmail));
}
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
    for (const [id, ride] of poolingRides.entries()) {
        const hasBooking = bookedRideIds.has(ride.id) || ride.availableSeats < ride.totalSeats;
        if (isPoolingRideExpired(ride, nowMs) && !hasBooking) {
            poolingRides.delete(id);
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
        var _a;
        const key = placeName.trim().toLowerCase();
        if (!key || key.length < 2)
            return null;
        if (geocodeCache.has(key))
            return (_a = geocodeCache.get(key)) !== null && _a !== void 0 ? _a : null;
        try {
            const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(placeName.trim())}`;
            const res = yield fetch(url, {
                headers: { 'User-Agent': 'AfterBrakes-PoolingSearch/1.0' },
                signal: AbortSignal.timeout(1800),
            });
            if (!res.ok) {
                geocodeCache.set(key, null);
                return null;
            }
            const items = (yield res.json());
            const first = items === null || items === void 0 ? void 0 : items[0];
            const lat = (first === null || first === void 0 ? void 0 : first.lat) ? Number(first.lat) : NaN;
            const lng = (first === null || first === void 0 ? void 0 : first.lon) ? Number(first.lon) : NaN;
            const coords = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
            geocodeCache.set(key, coords);
            return coords;
        }
        catch (_b) {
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
// GET /api/pooling/profile
router.get('/profile', dealer_routes_1.authenticateDealerUser, (req, res) => {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const profile = findPoolingProfile(userId, userEmail);
    return res.json({
        success: true,
        hasProfile: Boolean(profile === null || profile === void 0 ? void 0 : profile.verified),
        profile: profile || null,
    });
});
// POST /api/pooling/profile
router.post('/profile', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const { phone, collegeName, collegeIdFrontUrl, collegeIdBackUrl, dlUrl, dlBackUrl, upiId, name } = req.body || {};
    if (!phone || !String(collegeName || '').trim() || !collegeIdFrontUrl || !collegeIdBackUrl || !dlUrl || !dlBackUrl || !String(upiId || '').trim()) {
        return res.status(400).json({
            success: false,
            message: 'Phone number, College Name, College ID (front & back), Driving Licence (front & back), and UPI ID are required.',
        });
    }
    const existing = findPoolingProfile(userId, userEmail);
    const id = (existing === null || existing === void 0 ? void 0 : existing.id) || (userId ? `pool-${userId}` : `pool-${Date.now()}`);
    const now = new Date().toISOString();
    const record = {
        id,
        userId: userId || (existing === null || existing === void 0 ? void 0 : existing.userId) || id,
        email: userEmail || (existing === null || existing === void 0 ? void 0 : existing.email) || '',
        name: String(name || (existing === null || existing === void 0 ? void 0 : existing.name) || (userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student').trim(),
        phone: String(phone).trim(),
        collegeName: String(collegeName).trim(),
        collegeIdFrontUrl: String(collegeIdFrontUrl),
        collegeIdBackUrl: String(collegeIdBackUrl),
        dlUrl: String(dlUrl),
        dlBackUrl: String(dlBackUrl),
        upiId: String(upiId).trim(),
        verified: true,
        createdAt: (existing === null || existing === void 0 ? void 0 : existing.createdAt) || now,
        updatedAt: now,
    };
    poolingProfiles.set(id, record);
    lastRefresh = Date.now();
    void savePoolingStore();
    return res.json({
        success: true,
        message: 'Student pooling verification saved.',
        profile: record,
    });
}));
// GET /api/pooling/my-rides
router.get('/my-rides', dealer_routes_1.authenticateDealerUser, (req, res) => {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    pruneExpiredUnbookedRides();
    const rides = Array.from(poolingRides.values())
        .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail) && !isPoolingRideExpired(r))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ success: true, rides });
});
// POST /api/pooling/rides
router.post('/rides', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const profile = findPoolingProfile(userId, userEmail);
    if (!profile) {
        return res.status(403).json({ success: false, message: 'Complete student pooling verification first.' });
    }
    const { from, to, fromLat, fromLng, toLat, toLng, date, time, totalSeats, pricePerSeat, vehicleType, rcNumber } = req.body || {};
    if (!String(from || '').trim() || !String(to || '').trim() || !String(date || '').trim() || !String(time || '').trim()) {
        return res.status(400).json({ success: false, message: 'From, To, Date, and Time are required.' });
    }
    const cleanRcNumber = String(rcNumber || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (cleanRcNumber.replace(/[^A-Z0-9]/g, '').length < 5) {
        return res.status(400).json({ success: false, message: 'Please enter a valid RC plate number.' });
    }
    const cleanDate = String(date).slice(0, 10);
    const nowLocal = new Date();
    const localToday = new Date(nowLocal.getTime() + 330 * 60000).toISOString().slice(0, 10);
    if (cleanDate < localToday || isPoolingRideExpired({ date: cleanDate, time: String(time).trim() })) {
        return res.status(400).json({ success: false, message: 'Past dates or departure times cannot be selected for a ride.' });
    }
    const normalizedVehicleType = vehicleType === 'scooty' ? 'scooty' : vehicleType === 'bike' ? 'bike' : 'car';
    const isTwoWheeler = normalizedVehicleType === 'bike' || normalizedVehicleType === 'scooty';
    const seatsNum = Number(totalSeats);
    if (isTwoWheeler && seatsNum !== 1) {
        return res.status(400).json({ success: false, message: 'Bike and scooty pooling support strictly 1 seat.' });
    }
    if (!Number.isFinite(seatsNum) || seatsNum < 1 || seatsNum > 6) {
        return res.status(400).json({ success: false, message: 'Seats offered must be between 1 and 6.' });
    }
    const resolvedSeats = isTwoWheeler ? 1 : Math.round(seatsNum);
    const fareNum = Number(pricePerSeat);
    if (!Number.isFinite(fareNum) || fareNum <= 0) {
        return res.status(400).json({ success: false, message: 'Per-seat fare must be greater than ₹0.' });
    }
    if (fareNum * resolvedSeats > 1000) {
        return res.status(400).json({ success: false, message: 'Maximum fuel cost allowed is ₹1,000.' });
    }
    let resolvedFromLat = Number.isFinite(Number(fromLat)) ? Number(fromLat) : undefined;
    let resolvedFromLng = Number.isFinite(Number(fromLng)) ? Number(fromLng) : undefined;
    let resolvedToLat = Number.isFinite(Number(toLat)) ? Number(toLat) : undefined;
    let resolvedToLng = Number.isFinite(Number(toLng)) ? Number(toLng) : undefined;
    if (resolvedFromLat === undefined || resolvedFromLng === undefined || resolvedToLat === undefined || resolvedToLng === undefined) {
        const [geoFrom, geoTo] = yield Promise.all([
            resolvedFromLat === undefined || resolvedFromLng === undefined ? resolvePlaceCoords(String(from)) : Promise.resolve(null),
            resolvedToLat === undefined || resolvedToLng === undefined ? resolvePlaceCoords(String(to)) : Promise.resolve(null),
        ]);
        if (geoFrom) {
            resolvedFromLat = geoFrom.lat;
            resolvedFromLng = geoFrom.lng;
        }
        if (geoTo) {
            resolvedToLat = geoTo.lat;
            resolvedToLng = geoTo.lng;
        }
    }
    const now = new Date().toISOString();
    const id = `ride-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const ride = {
        id,
        hostUserId: profile.userId || userId,
        hostEmail: profile.email || userEmail,
        hostName: profile.name || profile.collegeName || 'Student Host',
        hostPhone: profile.phone,
        collegeName: profile.collegeName,
        vehicleType: normalizedVehicleType,
        rcNumber: cleanRcNumber,
        from: String(from).trim(),
        to: String(to).trim(),
        fromLat: resolvedFromLat,
        fromLng: resolvedFromLng,
        toLat: resolvedToLat,
        toLng: resolvedToLng,
        date: String(date).slice(0, 10),
        time: String(time).trim(),
        totalSeats: resolvedSeats,
        availableSeats: resolvedSeats,
        pricePerSeat: Math.round(fareNum),
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
    };
    poolingRides.set(id, ride);
    lastRefresh = Date.now();
    void savePoolingStore();
    return res.json({ success: true, ride });
}));
// DELETE /api/pooling/rides/:id
router.delete('/rides/:id', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.id);
    const ride = poolingRides.get(rideId);
    if (!ride || !ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail)) {
        return res.status(404).json({ success: false, message: 'Ride not found.' });
    }
    poolingRides.delete(rideId);
    lastRefresh = Date.now();
    void savePoolingStore();
    return res.json({ success: true, message: 'Ride deleted successfully.' });
}));
// GET /api/pooling/rides/search
router.get('/rides/search', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (poolingRides.size === 0) {
        yield refreshPoolingStore();
    }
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
            new Promise(resolve => setTimeout(() => resolve(null), 650)),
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
    const candidates = Array.from(poolingRides.values()).filter(ride => {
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
        const fromMatch = getLocationDistanceKm(qFrom, ride.from, parsedFromLat, parsedFromLng, ride.fromLat, ride.fromLng, radiusKm);
        if (!fromMatch.matched)
            return null;
        const toMatch = getLocationDistanceKm(qTo, ride.to, parsedToLat, parsedToLng, ride.toLat, ride.toLng, radiusKm);
        if (!toMatch.matched)
            return null;
        return {
            ride,
            totalDistanceKm: fromMatch.distanceKm + toMatch.distanceKm,
        };
    })
        .filter((entry) => entry !== null)
        .sort((a, b) => a.totalDistanceKm - b.totalDistanceKm ||
        a.ride.date.localeCompare(b.ride.date) ||
        new Date(b.ride.createdAt).getTime() - new Date(a.ride.createdAt).getTime())
        .map(entry => entry.ride);
    return res.json({ success: true, rides });
}));
// GET /api/pooling/rides/:id (Public share lookup by QR / link)
router.get('/rides/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const rideId = String(req.params.id || '').trim();
    if (!rideId) {
        return res.status(400).json({ success: false, message: 'Ride ID is required.' });
    }
    pruneExpiredUnbookedRides();
    let ride = poolingRides.get(rideId);
    if (!ride) {
        yield refreshPoolingStore();
        ride = poolingRides.get(rideId);
    }
    if (!ride || ride.status !== 'ACTIVE' || isPoolingRideExpired(ride)) {
        return res.status(404).json({ success: false, message: 'Pooling ride not found or has departed.' });
    }
    return res.json({ success: true, ride });
}));
// POST /api/pooling/rides/:id/book
router.post('/rides/:id/book', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in to book a pooling seat.' });
    }
    const rideId = String(req.params.id);
    const seatsRequested = Math.max(1, Math.min(6, Number(((_a = req.body) === null || _a === void 0 ? void 0 : _a.seats) || 1)));
    const passengerName = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.passengerName) || (userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student').trim();
    const passengerPhone = String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.passengerPhone) || '').trim();
    const pickupLocation = String(((_d = req.body) === null || _d === void 0 ? void 0 : _d.pickupLocation) || '').trim();
    const pickupLat = Number.isFinite(Number((_e = req.body) === null || _e === void 0 ? void 0 : _e.pickupLat)) ? Number((_f = req.body) === null || _f === void 0 ? void 0 : _f.pickupLat) : undefined;
    const pickupLng = Number.isFinite(Number((_g = req.body) === null || _g === void 0 ? void 0 : _g.pickupLng)) ? Number((_h = req.body) === null || _h === void 0 ? void 0 : _h.pickupLng) : undefined;
    const dropLocation = String(((_j = req.body) === null || _j === void 0 ? void 0 : _j.dropLocation) || '').trim();
    const dropLat = Number.isFinite(Number((_k = req.body) === null || _k === void 0 ? void 0 : _k.dropLat)) ? Number((_l = req.body) === null || _l === void 0 ? void 0 : _l.dropLat) : undefined;
    const dropLng = Number.isFinite(Number((_m = req.body) === null || _m === void 0 ? void 0 : _m.dropLng)) ? Number((_o = req.body) === null || _o === void 0 ? void 0 : _o.dropLng) : undefined;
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
        if (currentRide.availableSeats < seatsRequested) {
            return { error: `Only ${currentRide.availableSeats} seat(s) left on this ride.` };
        }
        const updatedRide = Object.assign(Object.assign({}, currentRide), { availableSeats: currentRide.availableSeats - seatsRequested, updatedAt: new Date().toISOString() });
        const hostProfile = findPoolingProfile(currentRide.hostUserId, currentRide.hostEmail || '');
        const booking = Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({ id: bookingId, bookingReference, rideId: currentRide.id, hostUserId: currentRide.hostUserId, hostName: currentRide.hostName, hostPhone: currentRide.hostPhone }, ((hostProfile === null || hostProfile === void 0 ? void 0 : hostProfile.upiId) ? { hostUpiId: hostProfile.upiId } : {})), { passengerUserId: userId || userEmail, passengerName, passengerEmail: userEmail, passengerPhone, seatsBooked: seatsRequested, pricePerSeat: currentRide.pricePerSeat, totalAmount: seatsRequested * currentRide.pricePerSeat, from: currentRide.from, to: currentRide.to, date: currentRide.date, time: currentRide.time, collegeName: currentRide.collegeName, vehicleType: currentRide.vehicleType }), (currentRide.rcNumber ? { rcNumber: currentRide.rcNumber } : {})), (currentRide.fromLat !== undefined ? { fromLat: currentRide.fromLat } : {})), (currentRide.fromLng !== undefined ? { fromLng: currentRide.fromLng } : {})), (currentRide.toLat !== undefined ? { toLat: currentRide.toLat } : {})), (currentRide.toLng !== undefined ? { toLng: currentRide.toLng } : {})), (pickupLocation ? { pickupLocation } : {})), (pickupLat !== undefined ? { pickupLat } : {})), (pickupLng !== undefined ? { pickupLng } : {})), (dropLocation ? { dropLocation } : {})), (dropLat !== undefined ? { dropLat } : {})), (dropLng !== undefined ? { dropLng } : {})), { status: 'CONFIRMED', createdAt: new Date().toISOString() });
        return { ride: updatedRide, booking };
    };
    try {
        const result = marketplaceRecords_1.usesMarketplaceDatabase
            ? yield (0, marketplaceRecords_1.reservePoolingRideSeats)(rideId, bookingId, decide)
            : decide(poolingRides.get(rideId));
        if (result.error || !result.ride || !result.booking) {
            return res.status(409).json({ success: false, message: result.error || 'Could not complete seat booking.' });
        }
        poolingRides.set(rideId, result.ride);
        poolingBookings.set(result.booking.id, result.booking);
        yield savePoolingStore();
        return res.json({ success: true, booking: result.booking, ride: result.ride });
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
    const myRideIds = new Set(Array.from(poolingRides.values())
        .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail))
        .map(r => r.id));
    const bookings = Array.from(poolingBookings.values())
        .filter(b => myRideIds.has(b.rideId) || b.hostUserId === userId)
        .map(b => {
        if (b.rcNumber)
            return b;
        const ride = poolingRides.get(b.rideId);
        return (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? Object.assign(Object.assign({}, b), { rcNumber: ride.rcNumber }) : b;
    })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ success: true, bookings });
}));
// GET /api/pooling/customer-bookings (Passenger view)
router.get('/customer-bookings', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const bookings = Array.from(poolingBookings.values())
        .filter(b => ownsUser(b.passengerUserId, b.passengerEmail, userId, userEmail))
        .map(b => {
        const ride = poolingRides.get(b.rideId);
        const hp = !b.hostUpiId ? findPoolingProfile(b.hostUserId, (ride === null || ride === void 0 ? void 0 : ride.hostEmail) || '') : undefined;
        return Object.assign(Object.assign(Object.assign({}, b), (!b.hostUpiId && (hp === null || hp === void 0 ? void 0 : hp.upiId) ? { hostUpiId: hp.upiId } : {})), (!b.rcNumber && (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? { rcNumber: ride.rcNumber } : {}));
    })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ success: true, bookings });
}));
// GET /api/pooling/chats (Only booked rides for current user — host or passenger)
router.get('/chats', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const threads = Array.from(poolingChats.values())
        .filter(t => {
        const ride = poolingRides.get(t.rideId);
        const isHost = ownsUser(t.hostUserId, ride === null || ride === void 0 ? void 0 : ride.hostEmail, userId, userEmail);
        const isPassenger = ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail);
        if (!isHost && !isPassenger)
            return false;
        return Boolean(findConfirmedBookingForChat(t.rideId, t.passengerUserId, t.passengerEmail));
    })
        .map(t => {
        if (t.rcNumber)
            return t;
        const ride = poolingRides.get(t.rideId);
        return (ride === null || ride === void 0 ? void 0 : ride.rcNumber) ? Object.assign(Object.assign({}, t), { rcNumber: ride.rcNumber }) : t;
    })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return res.json({ success: true, threads });
}));
// GET /api/pooling/chats/:rideId (Open or initialize thread strictly for a confirmed booked ride)
router.get('/chats/:rideId', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.rideId);
    let ride = poolingRides.get(rideId);
    if (!ride) {
        yield refreshPoolingStore();
        ride = poolingRides.get(rideId);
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
            void savePoolingStore();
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
            void savePoolingStore();
        }
    }
    return res.json({ success: true, thread: thread || null });
}));
// POST /api/pooling/chats/:rideId/messages
router.post('/chats/:rideId/messages', dealer_routes_1.authenticateDealerUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const { userId, userEmail } = getUserContext(req);
    if (!userId && !userEmail) {
        return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    const rideId = String(req.params.rideId);
    let ride = poolingRides.get(rideId);
    if (!ride) {
        yield refreshPoolingStore();
        ride = poolingRides.get(rideId);
    }
    if (!ride) {
        return res.status(404).json({ success: false, message: 'Ride not found.' });
    }
    const text = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.text) || '').trim();
    if (!text) {
        return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }
    const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
    const participantId = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.participantId) || '').trim();
    const threadIdQuery = String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.threadId) || '').trim();
    const senderName = String(((_d = req.body) === null || _d === void 0 ? void 0 : _d.senderName) || (isHost ? ride.hostName : ((userEmail === null || userEmail === void 0 ? void 0 : userEmail.split('@')[0]) || 'Student'))).trim();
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
                return res.status(403).json({ success: false, message: 'Chat is only available for booked rides.' });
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
            return res.status(403).json({ success: false, message: 'Book a seat on this ride to chat with the rider.' });
        }
        const passengerKey = bookingMatch.passengerUserId || userId || userEmail;
        const id = `chat:${rideId}:${passengerKey}`;
        thread =
            (threadIdQuery && poolingChats.get(threadIdQuery)) ||
                poolingChats.get(id) ||
                Array.from(poolingChats.values()).find(t => t.rideId === rideId && ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail));
        if (!thread) {
            thread = buildPoolingChatThread(id, ride, passengerKey, bookingMatch.passengerEmail || userEmail, senderName);
        }
    }
    if (!thread) {
        return res.status(404).json({ success: false, message: 'Chat conversation not found.' });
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
    thread.messages = [...thread.messages, msg];
    thread.updatedAt = msg.createdAt;
    poolingChats.set(thread.id, thread);
    lastRefresh = Date.now();
    void savePoolingStore();
    return res.json({ success: true, message: msg, thread });
}));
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
        for (const ride of poolingRides.values()) {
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
            return Object.assign(Object.assign({}, p), { ridesCount: (_b = (_a = (emailKey ? rideCounts.get(emailKey) : undefined)) !== null && _a !== void 0 ? _a : rideCounts.get(p.userId)) !== null && _b !== void 0 ? _b : 0 });
        })
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    });
}
function terminatePoolingAccountByEmail(email, userId, profileId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        yield refreshPoolingStore();
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (cleanEmail) {
            terminatedEmails.add(cleanEmail);
        }
        for (const [k, p] of poolingProfiles.entries()) {
            if ((profileId && p.id === profileId) ||
                (cleanEmail && ((_a = p.email) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase()) === cleanEmail) ||
                (userId && p.userId === userId)) {
                poolingProfiles.delete(k);
            }
        }
        const purgedRideIds = new Set();
        for (const [k, r] of poolingRides.entries()) {
            if ((cleanEmail && ((_b = r.hostEmail) === null || _b === void 0 ? void 0 : _b.trim().toLowerCase()) === cleanEmail) || (userId && r.hostUserId === userId)) {
                poolingRides.delete(k);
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
        for (const [k, b] of poolingBookings.entries()) {
            if (purgedRideIds.has(b.rideId) ||
                (cleanEmail && ((_d = b.passengerEmail) === null || _d === void 0 ? void 0 : _d.trim().toLowerCase()) === cleanEmail) ||
                (userId && (b.hostUserId === userId || b.passengerUserId === userId))) {
                poolingBookings.delete(k);
            }
        }
        lastRefresh = Date.now();
        yield savePoolingStore();
    });
}
exports.default = router;
