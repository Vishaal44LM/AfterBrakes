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
exports.authenticateAdmin = void 0;
const express_1 = require("express");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../utils/prisma");
const email_1 = require("../utils/email");
const privateDocuments_1 = require("../utils/privateDocuments");
const dealer_routes_1 = require("./dealer.routes");
const auth_controller_1 = require("../controllers/auth.controller");
const pooling_routes_1 = require("./pooling.routes");
const router = (0, express_1.Router)();
const ADMIN_EMAIL = 'afterbrakes@gmail.com';
// Fast query timeout helper to ensure admin requests never hang
const dbTimeout = (promise, fallback, ms = 1500) => Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms))
]);
/**
 * Access Control Middleware: strictly allows only afterbrakes@gmail.com
 */
const authenticateAdmin = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        return res.status(401).json({ success: false, message: 'Authorization token required.' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        const email = (decoded.email || '').trim().toLowerCase();
        if (email !== ADMIN_EMAIL) {
            return res.status(403).json({ success: false, message: 'Access denied: Admin credentials required.' });
        }
        req.adminEmail = email;
        req.adminId = decoded.id;
        next();
    }
    catch (err) {
        return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
    }
};
exports.authenticateAdmin = authenticateAdmin;
// Apply admin access check to all admin routes
router.use(exports.authenticateAdmin);
/**
 * GET /api/admin/me
 * Verifies admin credentials
 */
router.get('/me', (req, res) => {
    return res.json({
        success: true,
        isAdmin: true,
        email: req.adminEmail || ADMIN_EMAIL
    });
});
/**
 * GET /api/admin/stats
 * Overview dashboard stats for Admin Portal
 */
router.get('/stats', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        let totalDealers = 0;
        let pendingDealers = 0;
        let approvedDealers = 0;
        let rejectedDealers = 0;
        let totalCustomers = 0;
        let totalUsers = 0;
        let totalInvoices = 0;
        let totalRevenue = 0;
        // 1. Prisma DB Stats with rapid timeout protection
        let dbDealerIds = new Set();
        let dbBookingIds = new Set();
        const customerKeys = new Set();
        const userKeys = new Set();
        try {
            const [dbDealers, dbUsers, dbBookings,] = yield dbTimeout(Promise.all([
                ((_a = prisma_1.prisma.dealer) === null || _a === void 0 ? void 0 : _a.findMany({ select: { id: true, applicationStatus: true } })) || [],
                ((_b = prisma_1.prisma.user) === null || _b === void 0 ? void 0 : _b.findMany({ select: { id: true, email: true } })) || [],
                ((_c = prisma_1.prisma.booking) === null || _c === void 0 ? void 0 : _c.findMany({ select: { id: true, status: true, estimatedTotal: true, customerEmail: true, userId: true } })) || [],
            ]), [[], [], []], 1500);
            for (const u of (Array.isArray(dbUsers) ? dbUsers : [])) {
                const key = String((u === null || u === void 0 ? void 0 : u.email) || (u === null || u === void 0 ? void 0 : u.id) || '').trim().toLowerCase();
                if (key)
                    userKeys.add(key);
            }
            for (const u of auth_controller_1.memoryUsers.values()) {
                const key = String((u === null || u === void 0 ? void 0 : u.email) || (u === null || u === void 0 ? void 0 : u.id) || '').trim().toLowerCase();
                if (key)
                    userKeys.add(key);
            }
            totalUsers = userKeys.size;
            const mergedDealers = new Map();
            for (const d of (Array.isArray(dbDealers) ? dbDealers : [])) {
                if (d === null || d === void 0 ? void 0 : d.id) {
                    dbDealerIds.add(d.id);
                    mergedDealers.set(d.id, d.applicationStatus || 'PENDING_REVIEW');
                }
            }
            for (const d of dealer_routes_1.memoryDealers.values()) {
                mergedDealers.set(d.id, d.applicationStatus || 'PENDING_REVIEW');
            }
            totalDealers = mergedDealers.size;
            for (const st of mergedDealers.values()) {
                if (st === 'PENDING_REVIEW')
                    pendingDealers++;
                else if (st === 'APPROVED')
                    approvedDealers++;
                else if (st === 'REJECTED')
                    rejectedDealers++;
            }
            const mergedBookings = new Map();
            for (const b of (Array.isArray(dbBookings) ? dbBookings : [])) {
                if (b === null || b === void 0 ? void 0 : b.id) {
                    dbBookingIds.add(b.id);
                    const customerKey = String(b.customerEmail || b.userId || b.id).trim().toLowerCase();
                    mergedBookings.set(b.id, { status: b.status || 'UPCOMING', total: Number(b.estimatedTotal) || 0, customerKey });
                }
            }
            for (const b of dealer_routes_1.memoryBookings.values()) {
                const customerKey = String(b.customerEmail || b.userId || b.id).trim().toLowerCase();
                mergedBookings.set(b.id, { status: b.status || 'UPCOMING', total: Number(b.estimatedTotal) || 0, customerKey });
            }
            totalInvoices = mergedBookings.size;
            for (const b of mergedBookings.values()) {
                if (b.customerKey)
                    customerKeys.add(b.customerKey);
                if (b.status !== 'CANCELLED')
                    totalRevenue += b.total;
            }
            totalCustomers = customerKeys.size;
        }
        catch (_d) { }
        // 2. Fallback / Merge with Memory Store if DB call failed
        if (totalUsers === 0 && auth_controller_1.memoryUsers.size > 0) {
            for (const u of auth_controller_1.memoryUsers.values()) {
                const key = String((u === null || u === void 0 ? void 0 : u.email) || (u === null || u === void 0 ? void 0 : u.id) || '').trim().toLowerCase();
                if (key)
                    userKeys.add(key);
            }
            totalUsers = userKeys.size;
        }
        if (totalDealers === 0 && dealer_routes_1.memoryDealers.size > 0) {
            totalDealers = dealer_routes_1.memoryDealers.size;
            pendingDealers = Array.from(dealer_routes_1.memoryDealers.values()).filter(d => d.applicationStatus === 'PENDING_REVIEW').length;
            approvedDealers = Array.from(dealer_routes_1.memoryDealers.values()).filter(d => d.applicationStatus === 'APPROVED').length;
            rejectedDealers = Array.from(dealer_routes_1.memoryDealers.values()).filter(d => d.applicationStatus === 'REJECTED').length;
        }
        if (totalInvoices === 0 && dealer_routes_1.memoryBookings.size > 0) {
            totalInvoices = dealer_routes_1.memoryBookings.size;
            for (const b of dealer_routes_1.memoryBookings.values()) {
                const customerKey = String(b.customerEmail || b.userId || b.id).trim().toLowerCase();
                if (customerKey)
                    customerKeys.add(customerKey);
                if (b.status !== 'CANCELLED') {
                    totalRevenue += (b.estimatedTotal || 0);
                }
            }
            totalCustomers = customerKeys.size;
        }
        return res.json({
            success: true,
            stats: {
                totalDealers,
                pendingDealers,
                approvedDealers,
                rejectedDealers,
                totalCustomers,
                totalUsers,
                totalInvoices,
                totalRevenue
            }
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching stats' });
    }
}));
/**
 * GET /api/admin/dealers
 * List all dealers with their KYC documents (Aadhaar & DL), shop photo, address, and status
 */
router.get('/dealers', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        const dealerMap = new Map();
        // 1. Fetch from PostgreSQL Prisma with rapid timeout protection
        try {
            const dbDealers = yield dbTimeout((_a = prisma_1.prisma.dealer) === null || _a === void 0 ? void 0 : _a.findMany({
                include: {
                    identityDoc: true,
                    vehicles: true,
                    user: { select: { email: true, name: true } }
                },
                orderBy: { createdAt: 'desc' }
            }), [], 1500);
            if (Array.isArray(dbDealers)) {
                for (const d of dbDealers) {
                    const lat = d.latitude !== null && d.latitude !== undefined ? Number(d.latitude) : undefined;
                    const lng = d.longitude !== null && d.longitude !== undefined ? Number(d.longitude) : undefined;
                    const fullAddr = d.fullAddress || `${d.street || ''}, ${d.city || ''}, ${d.state || ''} ${d.pincode || ''}`.trim() || 'Nandhivaram, Guduvancheri, Chennai';
                    const gmapsQuery = d.businessName ? `${d.businessName}, ${fullAddr}` : fullAddr;
                    const gmaps = (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && lat !== 0)
                        ? `https://www.google.com/maps?q=${lat},${lng}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gmapsQuery)}`;
                    dealerMap.set(d.id, {
                        id: d.id,
                        userId: d.userId,
                        email: d.email || ((_b = d.user) === null || _b === void 0 ? void 0 : _b.email) || '',
                        ownerName: d.ownerName || ((_c = d.identityDoc) === null || _c === void 0 ? void 0 : _c.legalName) || ((_d = d.user) === null || _d === void 0 ? void 0 : _d.name) || '',
                        businessName: d.businessName,
                        phone: d.phone || ((_e = d.identityDoc) === null || _e === void 0 ? void 0 : _e.phone) || '',
                        fullAddress: fullAddr,
                        latitude: lat,
                        longitude: lng,
                        googleMapsUrl: gmaps,
                        shopTimings: d.shopTimings || '',
                        shopPhoto: d.shopPhoto || '',
                        applicationStatus: d.applicationStatus,
                        identityStatus: d.identityStatus,
                        locationStatus: d.locationStatus,
                        rejectionReason: d.rejectionReason,
                        createdAt: d.createdAt,
                        identityDoc: d.identityDoc ? {
                            legalName: d.identityDoc.legalName,
                            phone: d.identityDoc.phone,
                            dlNumber: d.identityDoc.dlNumber,
                            dlFrontUrl: d.identityDoc.dlFrontUrl,
                            dlBackUrl: d.identityDoc.dlBackUrl,
                            aadhaarNumber: d.identityDoc.aadhaarNumber,
                            aadhaarFrontUrl: d.identityDoc.aadhaarFrontUrl,
                            aadhaarBackUrl: d.identityDoc.aadhaarBackUrl,
                            consentGiven: d.identityDoc.consentGiven,
                            ocrStatus: d.identityDoc.ocrStatus
                        } : null,
                        vehicles: d.vehicles || [],
                        vehicleCount: ((_f = d.vehicles) === null || _f === void 0 ? void 0 : _f.length) || 0
                    });
                }
            }
        }
        catch (e) {
            console.warn('Prisma dealers fetch error in admin:', e);
        }
        // 2. Overlay / Merge from memoryDealers
        for (const [id, d] of dealer_routes_1.memoryDealers.entries()) {
            const existing = dealerMap.get(id);
            const vehicles = Array.from(dealer_routes_1.memoryVehicles.values()).filter(v => v.dealerId === id);
            const identityDoc = d.identityDoc || {
                legalName: d.legalName || d.ownerName || '',
                phone: d.phone || d.phone || '',
                dlNumber: d.dlNumber || '',
                dlFrontUrl: d.dlFrontUrl || '',
                dlBackUrl: d.dlBackUrl || '',
                aadhaarNumber: d.aadhaarNumber || '',
                aadhaarFrontUrl: d.aadhaarFrontUrl || '',
                aadhaarBackUrl: d.aadhaarBackUrl || '',
                consentGiven: true,
                ocrStatus: d.identityStatus || 'PROCESSING'
            };
            const lat = d.latitude !== null && d.latitude !== undefined ? Number(d.latitude) : existing === null || existing === void 0 ? void 0 : existing.latitude;
            const lng = d.longitude !== null && d.longitude !== undefined ? Number(d.longitude) : existing === null || existing === void 0 ? void 0 : existing.longitude;
            const fullAddr = d.fullAddress || (existing === null || existing === void 0 ? void 0 : existing.fullAddress) || `${d.street || ''}, ${d.city || ''}, ${d.state || ''} ${d.pincode || ''}`.trim() || 'Nandhivaram, Guduvancheri, Chennai';
            const gmapsQuery = d.businessName ? `${d.businessName}, ${fullAddr}` : fullAddr;
            const gmaps = (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && lat !== 0)
                ? `https://www.google.com/maps?q=${lat},${lng}`
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gmapsQuery)}`;
            dealerMap.set(id, {
                id,
                userId: d.userId || (existing === null || existing === void 0 ? void 0 : existing.userId) || 'user',
                email: d.email || (existing === null || existing === void 0 ? void 0 : existing.email) || '',
                ownerName: d.ownerName || (existing === null || existing === void 0 ? void 0 : existing.ownerName) || d.legalName || '',
                businessName: d.businessName,
                phone: d.phone || (existing === null || existing === void 0 ? void 0 : existing.phone) || '',
                fullAddress: fullAddr,
                latitude: lat,
                longitude: lng,
                googleMapsUrl: gmaps,
                shopTimings: d.shopTimings || (existing === null || existing === void 0 ? void 0 : existing.shopTimings) || '',
                shopPhoto: d.shopPhoto || (existing === null || existing === void 0 ? void 0 : existing.shopPhoto) || '',
                applicationStatus: d.applicationStatus || (existing === null || existing === void 0 ? void 0 : existing.applicationStatus) || 'DRAFT',
                identityStatus: d.identityStatus || (existing === null || existing === void 0 ? void 0 : existing.identityStatus) || 'NOT_SUBMITTED',
                locationStatus: d.locationStatus || (existing === null || existing === void 0 ? void 0 : existing.locationStatus) || 'NOT_SUBMITTED',
                rejectionReason: d.rejectionReason || (existing === null || existing === void 0 ? void 0 : existing.rejectionReason) || '',
                createdAt: d.createdAt || (existing === null || existing === void 0 ? void 0 : existing.createdAt) || new Date().toISOString(),
                identityDoc: identityDoc.dlFrontUrl || identityDoc.aadhaarFrontUrl ? identityDoc : existing === null || existing === void 0 ? void 0 : existing.identityDoc,
                vehicles: vehicles.length > 0 ? vehicles : ((existing === null || existing === void 0 ? void 0 : existing.vehicles) || []),
                vehicleCount: vehicles.length > 0 ? vehicles.length : ((existing === null || existing === void 0 ? void 0 : existing.vehicleCount) || 0)
            });
        }
        const dealers = Array.from(dealerMap.values()).sort((a, b) => {
            // Pending review first, then by date descending
            if (a.applicationStatus === 'PENDING_REVIEW' && b.applicationStatus !== 'PENDING_REVIEW')
                return -1;
            if (b.applicationStatus === 'PENDING_REVIEW' && a.applicationStatus !== 'PENDING_REVIEW')
                return 1;
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
        return res.json({ success: true, dealers });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching dealers' });
    }
}));
/**
 * POST /api/admin/dealers/:dealerId/approve
 * Manually review and approve a dealer so they go ACTIVE and can list vehicles
 */
router.post('/dealers/:dealerId/approve', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    const dealerId = String(req.params.dealerId);
    try {
        yield (0, dealer_routes_1.refreshMarketplace)(true);
        let updated = false;
        let resolvedEmail = '';
        let resolvedName = '';
        let resolvedShopName = '';
        // 1. Update In-Memory
        const d = dealer_routes_1.memoryDealers.get(dealerId);
        if (d) {
            d.applicationStatus = 'APPROVED';
            d.identityStatus = 'APPROVED';
            d.locationStatus = 'APPROVED';
            d.rejectionReason = undefined;
            d.updatedAt = new Date().toISOString();
            dealer_routes_1.memoryDealers.set(dealerId, d);
            resolvedEmail = d.email || '';
            resolvedName = d.ownerName || d.businessName || '';
            resolvedShopName = d.businessName || '';
            updated = true;
        }
        // 2. Update PostgreSQL Prisma
        try {
            const dbDealer = yield (_a = prisma_1.prisma.dealer) === null || _a === void 0 ? void 0 : _a.findFirst({
                where: { OR: [{ id: dealerId }, ...((d === null || d === void 0 ? void 0 : d.userId) ? [{ userId: d.userId }] : [])] },
                include: { user: { select: { email: true, name: true } } }
            });
            if (dbDealer) {
                yield (_b = prisma_1.prisma.dealer) === null || _b === void 0 ? void 0 : _b.update({
                    where: { id: dbDealer.id },
                    data: {
                        applicationStatus: 'APPROVED',
                        identityStatus: 'APPROVED',
                        locationStatus: 'APPROVED',
                        rejectionReason: null
                    }
                });
                yield (_c = prisma_1.prisma.vehicle) === null || _c === void 0 ? void 0 : _c.updateMany({
                    where: { dealerId: dbDealer.id, listingStatus: 'PENDING_REVIEW' },
                    data: { listingStatus: 'APPROVED' }
                }).catch(() => { });
                resolvedEmail = resolvedEmail || dbDealer.email || ((_d = dbDealer.user) === null || _d === void 0 ? void 0 : _d.email) || '';
                resolvedName = resolvedName || dbDealer.ownerName || ((_e = dbDealer.user) === null || _e === void 0 ? void 0 : _e.name) || dbDealer.businessName || '';
                resolvedShopName = resolvedShopName || dbDealer.businessName || '';
                updated = true;
            }
        }
        catch (e) {
            console.warn('Prisma dealer approve error:', e);
        }
        if (!updated) {
            return res.status(404).json({ success: false, message: 'Dealer record not found.' });
        }
        // Approve all PENDING_REVIEW vehicles belonging to this dealer
        const approvedVehicleNames = [];
        for (const vehicle of dealer_routes_1.memoryVehicles.values()) {
            if (vehicle.dealerId === dealerId && vehicle.listingStatus === 'PENDING_REVIEW') {
                vehicle.listingStatus = 'APPROVED';
                vehicle.updatedAt = new Date().toISOString();
                dealer_routes_1.memoryVehicles.set(vehicle.id, vehicle);
                const name = `${vehicle.manufacturer || ''} ${vehicle.model || ''}`.trim();
                if (name)
                    approvedVehicleNames.push(name);
            }
        }
        yield (0, dealer_routes_1.saveStoreToDisk)();
        // Push "Your Vehicle Rental is Alive" email for this admin acceptance
        if (resolvedEmail) {
            void (0, email_1.sendVehicleLiveEmail)({
                toEmail: resolvedEmail,
                dealerName: resolvedName || resolvedShopName || 'Partner',
                vehicleName: approvedVehicleNames.length > 0 ? approvedVehicleNames.join(', ') : undefined,
                shopName: resolvedShopName || undefined
            }).catch((e) => console.warn('[Admin] Dealer approval email error:', e));
        }
        return res.json({
            success: true,
            message: 'Dealer successfully verified and approved. Dealer and vehicles are now live.',
            status: 'APPROVED'
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error approving dealer' });
    }
}));
/**
 * POST /api/admin/dealers/:dealerId/reject
 * Reject a dealer application with an optional reason
 */
router.post('/dealers/:dealerId/reject', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const dealerId = String(req.params.dealerId);
    const { reason = 'Information or documents did not meet verification standards.' } = req.body || {};
    try {
        yield (0, dealer_routes_1.refreshMarketplace)(true);
        let updated = false;
        // 1. Update In-Memory
        const d = dealer_routes_1.memoryDealers.get(dealerId);
        if (d) {
            d.applicationStatus = 'REJECTED';
            d.rejectionReason = reason;
            d.updatedAt = new Date().toISOString();
            dealer_routes_1.memoryDealers.set(dealerId, d);
            yield (0, dealer_routes_1.saveStoreToDisk)();
            updated = true;
        }
        // 2. Update PostgreSQL Prisma
        try {
            const orConds = [{ id: dealerId }];
            if (d === null || d === void 0 ? void 0 : d.userId)
                orConds.push({ userId: d.userId });
            const dbDealer = yield (_a = prisma_1.prisma.dealer) === null || _a === void 0 ? void 0 : _a.findFirst({
                where: { OR: orConds }
            });
            if (dbDealer) {
                yield (_b = prisma_1.prisma.dealer) === null || _b === void 0 ? void 0 : _b.update({
                    where: { id: dbDealer.id },
                    data: {
                        applicationStatus: 'REJECTED',
                        rejectionReason: reason
                    }
                });
                updated = true;
            }
        }
        catch (e) {
            console.warn('Prisma dealer reject error:', e);
        }
        if (!updated) {
            return res.status(404).json({ success: false, message: 'Dealer record not found.' });
        }
        return res.json({
            success: true,
            message: 'Dealer application marked as rejected.',
            status: 'REJECTED'
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error rejecting dealer' });
    }
}));
/**
 * GET /api/admin/users
 * List ALL registered / logged-in users across After Brakes
 */
router.get('/users', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        const usersMap = new Map();
        // 1. Prisma DB Users with rapid timeout protection
        try {
            const dbUsers = yield dbTimeout((_a = prisma_1.prisma.user) === null || _a === void 0 ? void 0 : _a.findMany({
                include: {
                    bookings: { select: { id: true } }
                },
                orderBy: { createdAt: 'desc' }
            }), [], 1500);
            if (Array.isArray(dbUsers)) {
                for (const u of dbUsers) {
                    const emailKey = String(u.email || '').trim().toLowerCase() || u.id;
                    usersMap.set(emailKey, {
                        id: u.id,
                        email: u.email,
                        name: u.name || 'User',
                        phone: '',
                        provider: u.provider || 'email',
                        bookingCount: ((_b = u.bookings) === null || _b === void 0 ? void 0 : _b.length) || 0,
                        createdAt: u.createdAt,
                        updatedAt: u.updatedAt || u.createdAt,
                    });
                }
            }
        }
        catch (e) {
            console.warn('Prisma users fetch error in admin:', e);
        }
        // 2. Overlay / Merge file-backed memoryUsers (adds phone or fallback-only logins)
        for (const u of auth_controller_1.memoryUsers.values()) {
            const emailKey = String((u === null || u === void 0 ? void 0 : u.email) || '').trim().toLowerCase();
            if (!emailKey)
                continue;
            const existing = usersMap.get(emailKey);
            if (existing) {
                if (!existing.phone && u.phone)
                    existing.phone = u.phone;
                if ((!existing.name || existing.name === 'User') && u.name)
                    existing.name = u.name;
            }
            else {
                usersMap.set(emailKey, {
                    id: u.id,
                    email: u.email,
                    name: u.name || 'User',
                    phone: u.phone || '',
                    provider: 'email',
                    bookingCount: 0,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                });
            }
        }
        // 3. Reconcile rental booking counts from memoryBookings as well
        const memBookingCounts = new Map();
        for (const b of dealer_routes_1.memoryBookings.values()) {
            const emailKey = String(b.customerEmail || '').trim().toLowerCase();
            if (!emailKey)
                continue;
            if (!memBookingCounts.has(emailKey))
                memBookingCounts.set(emailKey, new Set());
            memBookingCounts.get(emailKey).add(b.id);
        }
        for (const [emailKey, bookingIds] of memBookingCounts.entries()) {
            const entry = usersMap.get(emailKey);
            if (entry && bookingIds.size > entry.bookingCount) {
                entry.bookingCount = bookingIds.size;
            }
        }
        const users = Array.from(usersMap.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return res.json({ success: true, users });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching users' });
    }
}));
/**
 * GET /api/admin/customers
 * List ONLY customers who have made at least one rental booking
 */
router.get('/customers', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        const userByEmail = new Map();
        const mergedBookings = new Map();
        try {
            const [dbUsers, dbBookings] = yield dbTimeout(Promise.all([
                ((_a = prisma_1.prisma.user) === null || _a === void 0 ? void 0 : _a.findMany({ select: { id: true, email: true, name: true, provider: true, createdAt: true } })) || [],
                ((_b = prisma_1.prisma.booking) === null || _b === void 0 ? void 0 : _b.findMany({ orderBy: { createdAt: 'desc' } })) || [],
            ]), [[], []], 1500);
            for (const u of (Array.isArray(dbUsers) ? dbUsers : [])) {
                const emailKey = String((u === null || u === void 0 ? void 0 : u.email) || '').trim().toLowerCase();
                if (emailKey)
                    userByEmail.set(emailKey, u);
            }
            for (const b of (Array.isArray(dbBookings) ? dbBookings : [])) {
                if (b === null || b === void 0 ? void 0 : b.id)
                    mergedBookings.set(b.id, b);
            }
        }
        catch (e) {
            console.warn('Prisma rental customers fetch error in admin:', e);
        }
        for (const b of dealer_routes_1.memoryBookings.values()) {
            if (b === null || b === void 0 ? void 0 : b.id)
                mergedBookings.set(b.id, b);
        }
        const customersMap = new Map();
        for (const b of mergedBookings.values()) {
            const email = String(b.customerEmail || '').trim();
            const emailKey = email.toLowerCase();
            const groupKey = emailKey || String(b.userId || b.id).trim().toLowerCase();
            if (!groupKey)
                continue;
            const user = emailKey ? userByEmail.get(emailKey) : undefined;
            const bookingDate = b.createdAt || b.startDate || new Date().toISOString();
            const amount = b.status !== 'CANCELLED' ? (Number(b.estimatedTotal) || 0) : 0;
            const existing = customersMap.get(groupKey);
            if (existing) {
                existing.bookingCount += 1;
                existing.totalSpent += amount;
                if (!existing.phone && b.customerPhone)
                    existing.phone = b.customerPhone;
                if (new Date(bookingDate).getTime() > new Date(existing.lastBookingDate).getTime()) {
                    existing.lastBookingDate = bookingDate;
                }
                if (new Date(bookingDate).getTime() < new Date(existing.createdAt).getTime()) {
                    existing.createdAt = bookingDate;
                }
            }
            else {
                customersMap.set(groupKey, {
                    id: (user === null || user === void 0 ? void 0 : user.id) || b.userId || `cust-${groupKey}`,
                    email: email || (user === null || user === void 0 ? void 0 : user.email) || '',
                    name: b.customerName || (user === null || user === void 0 ? void 0 : user.name) || 'Customer',
                    phone: b.customerPhone || '',
                    provider: (user === null || user === void 0 ? void 0 : user.provider) || 'email',
                    bookingCount: 1,
                    totalSpent: amount,
                    lastBookingDate: bookingDate,
                    createdAt: (user === null || user === void 0 ? void 0 : user.createdAt) || bookingDate,
                });
            }
        }
        const customers = Array.from(customersMap.values()).sort((a, b) => new Date(b.lastBookingDate || b.createdAt).getTime() - new Date(a.lastBookingDate || a.createdAt).getTime());
        return res.json({ success: true, customers });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching customers' });
    }
}));
/**
 * GET /api/admin/invoices
 * List all bookings / invoices across the entire platform
 */
router.get('/invoices', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        const invoicesMap = new Map();
        // 1. Prisma DB Bookings with rapid timeout protection
        try {
            const dbBookings = yield dbTimeout((_a = prisma_1.prisma.booking) === null || _a === void 0 ? void 0 : _a.findMany({
                include: {
                    dealer: { select: { businessName: true, phone: true, email: true } },
                    vehicle: { select: { manufacturer: true, model: true, rcNumber: true, year: true } }
                },
                orderBy: { createdAt: 'desc' }
            }), [], 1500);
            if (Array.isArray(dbBookings)) {
                for (const b of dbBookings) {
                    invoicesMap.set(b.id, {
                        id: b.id,
                        bookingReference: b.bookingReference,
                        customerName: b.customerName,
                        customerEmail: b.customerEmail || '',
                        customerPhone: b.customerPhone || '',
                        dealerName: ((_b = b.dealer) === null || _b === void 0 ? void 0 : _b.businessName) || 'Host',
                        dealerPhone: ((_c = b.dealer) === null || _c === void 0 ? void 0 : _c.phone) || '',
                        dealerEmail: ((_d = b.dealer) === null || _d === void 0 ? void 0 : _d.email) || '',
                        vehicleName: b.vehicle ? `${b.vehicle.manufacturer} ${b.vehicle.model}` : 'Vehicle',
                        rcNumber: ((_e = b.vehicle) === null || _e === void 0 ? void 0 : _e.rcNumber) || '',
                        startDate: b.startDate,
                        endDate: b.endDate,
                        startTime: b.startTime || '9:00 AM',
                        endTime: b.endTime || '9:00 PM',
                        durationDays: b.durationDays || 1,
                        rentalPrice: b.rentalPrice || 0,
                        deliveryFee: b.deliveryFee || 0,
                        estimatedTotal: b.estimatedTotal || 0,
                        hasDelivery: b.hasDelivery || false,
                        deliveryAddress: b.deliveryAddress || '',
                        status: b.status,
                        createdAt: b.createdAt
                    });
                }
            }
        }
        catch (e) {
            console.warn('Prisma bookings fetch error in admin:', e);
        }
        // 2. Overlay / Merge from memoryBookings
        for (const [id, b] of dealer_routes_1.memoryBookings.entries()) {
            const dealer = dealer_routes_1.memoryDealers.get(b.dealerId);
            const vehicle = dealer_routes_1.memoryVehicles.get(b.vehicleId);
            invoicesMap.set(id, {
                id,
                bookingReference: b.bookingReference || `AB-${id.slice(-6).toUpperCase()}`,
                customerName: b.customerName,
                customerEmail: b.customerEmail || '',
                customerPhone: b.customerPhone || '',
                dealerName: (dealer === null || dealer === void 0 ? void 0 : dealer.businessName) || b.dealerName || 'Host',
                dealerPhone: (dealer === null || dealer === void 0 ? void 0 : dealer.phone) || '',
                dealerEmail: (dealer === null || dealer === void 0 ? void 0 : dealer.email) || '',
                vehicleName: vehicle ? `${vehicle.brand || vehicle.manufacturer || ''} ${vehicle.model}`.trim() : (b.vehicleName || 'Vehicle'),
                rcNumber: (vehicle === null || vehicle === void 0 ? void 0 : vehicle.rcNumber) || '',
                startDate: b.startDate,
                endDate: b.endDate,
                startTime: b.startTime || '9:00 AM',
                endTime: b.endTime || '9:00 PM',
                durationDays: b.durationDays || 1,
                rentalPrice: b.rentalPrice || 0,
                deliveryFee: b.deliveryFee || 0,
                estimatedTotal: b.estimatedTotal || 0,
                depositAmount: b.depositAmount || 0,
                hasDelivery: Boolean(b.deliveryAddress),
                deliveryAddress: b.deliveryAddress || '',
                status: b.status || 'UPCOMING',
                paymentStatus: b.paymentStatus,
                createdAt: b.createdAt || new Date().toISOString()
            });
        }
        const invoices = Array.from(invoicesMap.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return res.json({ success: true, invoices });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching invoices' });
    }
}));
/**
 * POST /api/admin/vehicles/:vehicleId/approve
 * Approve a vehicle listing — makes it live for customers and sends email to dealer
 */
router.post('/vehicles/:vehicleId/approve', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const vehicleId = String(req.params.vehicleId);
    try {
        yield (0, dealer_routes_1.refreshMarketplace)(true);
        const vehicle = dealer_routes_1.memoryVehicles.get(vehicleId);
        if (!vehicle) {
            return res.status(404).json({ success: false, message: 'Vehicle not found.' });
        }
        vehicle.listingStatus = 'APPROVED';
        vehicle.updatedAt = new Date().toISOString();
        dealer_routes_1.memoryVehicles.set(vehicleId, vehicle);
        yield (0, dealer_routes_1.saveStoreToDisk)();
        try {
            yield (_a = prisma_1.prisma.vehicle) === null || _a === void 0 ? void 0 : _a.updateMany({
                where: { id: vehicleId },
                data: { listingStatus: 'APPROVED' }
            }).catch(() => { });
        }
        catch (_b) { }
        // Send "Your Vehicle Rental is Alive" email to dealer for every admin acceptance
        void (() => __awaiter(void 0, void 0, void 0, function* () {
            var _a, _b, _c;
            try {
                const dealer = dealer_routes_1.memoryDealers.get(vehicle.dealerId);
                let dealerEmail = (dealer === null || dealer === void 0 ? void 0 : dealer.email) || '';
                let dealerName = (dealer === null || dealer === void 0 ? void 0 : dealer.ownerName) || (dealer === null || dealer === void 0 ? void 0 : dealer.businessName) || '';
                let shopName = (dealer === null || dealer === void 0 ? void 0 : dealer.businessName) || '';
                if (!dealerEmail) {
                    const dbDealer = yield (_a = prisma_1.prisma.dealer) === null || _a === void 0 ? void 0 : _a.findFirst({
                        where: { id: vehicle.dealerId },
                        include: { user: { select: { email: true, name: true } } }
                    }).catch(() => null);
                    dealerEmail = (dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.email) || ((_b = dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.user) === null || _b === void 0 ? void 0 : _b.email) || '';
                    dealerName = dealerName || (dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.ownerName) || ((_c = dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.user) === null || _c === void 0 ? void 0 : _c.name) || (dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.businessName) || '';
                    shopName = shopName || (dbDealer === null || dbDealer === void 0 ? void 0 : dbDealer.businessName) || '';
                }
                if (dealerEmail) {
                    const vehicleName = `${vehicle.manufacturer || ''} ${vehicle.model || ''}`.trim() || 'Vehicle';
                    yield (0, email_1.sendVehicleLiveEmail)({
                        toEmail: dealerEmail,
                        dealerName: dealerName || shopName || 'Partner',
                        vehicleName,
                        shopName: shopName || undefined
                    });
                }
            }
            catch (e) {
                console.warn('[Admin] Vehicle live email error:', e);
            }
        }))();
        return res.json({ success: true, message: 'Vehicle approved and is now live.', listingStatus: 'APPROVED' });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error approving vehicle' });
    }
}));
/**
 * POST /api/admin/vehicles/:vehicleId/reject
 * Reject a vehicle listing with optional reason
 */
router.post('/vehicles/:vehicleId/reject', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const vehicleId = String(req.params.vehicleId);
    const { reason = 'Vehicle did not meet listing requirements.' } = req.body || {};
    try {
        yield (0, dealer_routes_1.refreshMarketplace)(true);
        const vehicle = dealer_routes_1.memoryVehicles.get(vehicleId);
        if (!vehicle) {
            return res.status(404).json({ success: false, message: 'Vehicle not found.' });
        }
        vehicle.listingStatus = 'REJECTED';
        vehicle.updatedAt = new Date().toISOString();
        dealer_routes_1.memoryVehicles.set(vehicleId, vehicle);
        yield (0, dealer_routes_1.saveStoreToDisk)();
        return res.json({ success: true, message: 'Vehicle rejected.', listingStatus: 'REJECTED', reason });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error rejecting vehicle' });
    }
}));
/**
 * GET /api/admin/vehicles
 * List all vehicles across the platform with their listing status
 */
router.get('/vehicles', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield (0, dealer_routes_1.refreshMarketplace)();
        const vehicles = Array.from(dealer_routes_1.memoryVehicles.values())
            .filter(v => !v.id.startsWith('veh-1792168210730') && !v.id.startsWith('veh-bike-'))
            .map(v => {
            var _a;
            const dealer = dealer_routes_1.memoryDealers.get(v.dealerId);
            return {
                id: v.id,
                dealerId: v.dealerId,
                dealerName: (dealer === null || dealer === void 0 ? void 0 : dealer.businessName) || 'Unknown',
                dealerEmail: (dealer === null || dealer === void 0 ? void 0 : dealer.email) || '',
                dealerStatus: (dealer === null || dealer === void 0 ? void 0 : dealer.applicationStatus) || 'PENDING_REVIEW',
                vehicleName: `${v.manufacturer || ''} ${v.model || ''}`.trim(),
                vehicleType: v.vehicleType,
                rcNumber: v.rcNumber || '',
                year: v.year,
                pricePerDay: v.pricePerDay,
                listingStatus: v.listingStatus || 'APPROVED',
                availabilityStatus: v.availabilityStatus,
                createdAt: v.createdAt,
                photos: ((_a = v.photos) === null || _a === void 0 ? void 0 : _a.slice(0, 1)) || []
            };
        }).sort((a, b) => {
            // Show PENDING_REVIEW first
            if (a.listingStatus === 'PENDING_REVIEW' && b.listingStatus !== 'PENDING_REVIEW')
                return -1;
            if (b.listingStatus === 'PENDING_REVIEW' && a.listingStatus !== 'PENDING_REVIEW')
                return 1;
            return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });
        return res.json({ success: true, vehicles });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching vehicles' });
    }
}));
/**
 * GET /api/admin/pooling
 * View verified pooling members & their submitted ID proofs (no approval step)
 */
router.get('/pooling', (_req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const [members, hailers, reports] = yield Promise.all([
            (0, pooling_routes_1.getAdminPoolingMembers)(),
            (0, pooling_routes_1.getAdminPoolingHailers)(),
            (0, pooling_routes_1.getAdminPoolingReports)(),
        ]);
        return res.json({ success: true, members, hailers, reports });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error fetching pooling accounts' });
    }
}));
/**
 * POST /api/admin/pooling/reports/:id/resolve
 * Marks a chat report as dealt with
 */
router.post('/pooling/reports/:id/resolve', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const report = yield (0, pooling_routes_1.resolvePoolingReport)(String(req.params.id));
        if (!report)
            return res.status(404).json({ success: false, message: 'Report not found.' });
        return res.json({ success: true, report });
    }
    catch (_a) {
        return res.status(503).json({ success: false, message: 'Could not update this report. Please try again.' });
    }
}));
/**
 * POST /api/admin/pooling/terminate
 * Terminates a pooling user's account strictly for that specific email ID
 */
router.post('/pooling/terminate', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const email = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.email) || '').trim().toLowerCase();
    const userId = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.userId) || '').trim() || undefined;
    const profileId = String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.profileId) || '').trim() || undefined;
    if (!email) {
        return res.status(400).json({ success: false, message: 'Email address is required to terminate account.' });
    }
    if (email === ADMIN_EMAIL) {
        return res.status(403).json({ success: false, message: 'Cannot terminate admin account.' });
    }
    try {
        yield (0, pooling_routes_1.terminatePoolingAccountByEmail)(email, userId, profileId);
        (0, auth_controller_1.deleteUserFromStore)(userId, email);
        yield (0, dealer_routes_1.purgeDealerAndUserData)(userId || '', email, true);
        yield (0, dealer_routes_1.clearCustomerWishlist)(email);
        yield (0, privateDocuments_1.deletePrivateDocumentsFor)(email);
        return res.json({ success: true, message: `Account (${email}) terminated permanently.` });
    }
    catch (err) {
        return res.status(500).json({ success: false, message: err.message || 'Error terminating account' });
    }
}));
exports.default = router;
