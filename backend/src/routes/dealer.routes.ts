import { atMost } from '../utils/atMost';
import { Router, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { prisma } from '../utils/prisma';
import { processDocumentOCR, validateDLNumber, validateAadhaarNumber } from '../utils/ocrService';
import { sendInvoiceEmail, sendVehicleLiveEmail } from '../utils/email';
import { deleteWishlistRecords, readLegacyMarketplaceRecords, readMarketplaceRecords, readWishlistRecords, updateMarketplaceVehicle, reserveMarketplaceVehicle, seedMarketplaceRecords, usesMarketplaceDatabase, writeMarketplaceChanges } from '../utils/marketplaceRecords';
import type { MarketplaceChange, MarketplaceRecord } from '../utils/marketplaceRecords';
import { calculateDistanceKm, deliveryTerms, fullDayBikeRental } from '../utils/handover';
import { rentalBoundary, rentalDatesOverlap } from '../utils/rentalDates';
import type { RentalDates } from '../utils/rentalDates';
import { hasVerifiedPoolingProfile } from '../utils/hostRoleGuard';
import { quoteRental } from '../utils/rentalPricing';
import { alertRentalBooked, alertRentalCancelled, alertShopClosed } from '../utils/rentalAlerts';

const router = Router();

// In-Memory fallback store for dealers, vehicles, and bookings
export interface InMemoryDealer {
  id: string;
  userId: string;
  businessName: string;
  ownerName?: string;
  phone?: string;
  upiId?: string;
  email?: string;
  country: string;
  timingFrom?: string;
  timingTo?: string;
  shopTimings?: string;
  closedDates?: string[];
  flatHouse?: string;
  street?: string;
  landmark?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  addressConfirmed?: boolean;
  fullAddress?: string;
  latitude: number;
  longitude: number;
  shopPhoto?: string;
  rating?: number;
  ratingCount?: number;
  /** Exact total of all stars, so the average never drifts from rounding. */
  ratingSum?: number;
  applicationStatus: 'DRAFT' | 'SUBMITTED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  identityStatus: 'NOT_SUBMITTED' | 'PROCESSING' | 'ACTION_REQUIRED' | 'APPROVED' | 'REJECTED';
  locationStatus: 'NOT_SUBMITTED' | 'PROCESSING' | 'ACTION_REQUIRED' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string;
  bankAccountHolder?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  panNumber?: string;
  payoutDetails?: {
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    panNumber: string;
    account_id?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface InMemoryVehicle {
  id: string;
  dealerId: string;
  vehicleType?: 'car' | 'bike';
  cc?: number | string;
  manufacturer: string;
  model: string;
  variant: string;
  year: number;
  fuelType: string;
  transmission: string;
  seats: number;
  rcNumber: string;
  rcDocUrl?: string;
  odometer?: number;
  isSanitized: boolean;
  sanitizationPolicy?: string;
  mileagePolicy: 'unlimited' | 'limited';
  includedKmPerDay?: number;
  extraKmCharge?: number;
  pricePerDay: number;
  discountedPrice?: number;
  depositAmount?: number;
  hourlyRates?: Record<number, number>;
  photos: string[];
  listingStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'UNLISTED';
  unavailableDates?: { startDate: string; endDate: string } | null;
  availabilityStatus: 'AVAILABLE' | 'BOOKED' | 'MAINTENANCE' | 'NOT_AVAILABLE';
  airConditioning?: 'Yes' | 'No' | string;
  hasAc?: boolean;
  bikeDeliveryEnabled?: boolean;
  deliveryOption?: 'self_pickup' | 'delivery_and_pickup';
  createdAt: string;
  updatedAt: string;
}

export interface InMemoryBooking {
  id: string;
  vehicleId: string;
  dealerId: string;
  userId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  bookingReference: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  durationDays: number;
  rentalPrice: number;
  depositAmount?: number;
  hasDelivery: boolean;
  deliveryFee: number;
  deliveryAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  pickupAddress?: string;
  pickupLat?: number;
  pickupLng?: number;
  sameAsDelivery?: boolean;
  estimatedTotal: number;
  status: 'ACTIVE' | 'IN PROGRESS' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  dlDocUrl?: string;
  dlBackDocUrl?: string;
  aadhaarDocUrl?: string;
  dlNumber?: string;
  aadhaarNumber?: string;
  dealerPhone?: string;
  dealerEmail?: string;
  dealerName?: string;
  dealerAddress?: string;
  dealerUpiId?: string;
  paymentMethod?: string;
  paymentStatus?: 'PAID' | 'PENDING' | 'FAILED';
  paymentId?: string;
  vehicleSnapshot?: object;
  isHourly?: boolean;
  hoursCount?: number;
}

export const memoryDealers = new Map<string, InMemoryDealer>();
export const memoryVehicles = new Map<string, InMemoryVehicle>();
export const memoryBookings = new Map<string, InMemoryBooking>();

const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const DEMO_VEHICLE_IDS = new Set(['veh-1792168210730-71', 'veh-bike-101', 'veh-bike-102']);
const DEMO_BOOKING_IDS = new Set(['bk-1792175055497', 'bk-1792230668610', 'bk-1792000000001']);

export const loadStoreFromDisk = () => {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const data = JSON.parse(raw);
      if (Array.isArray(data.dealers)) {
        memoryDealers.clear();
        for (const d of data.dealers) {
          memoryDealers.set(d.id, {
            ...d,
            rating: typeof d.rating === 'number' ? d.rating : 0,
            ratingCount: typeof d.ratingCount === 'number' ? d.ratingCount : 0
          });
        }
      }
      if (Array.isArray(data.vehicles)) {
        memoryVehicles.clear();
        for (const v of data.vehicles) {
          if (DEMO_VEHICLE_IDS.has(v.id)) continue;
          if (v.sanitizationPolicy && v.sanitizationPolicy.includes('Deep cleaned')) {
            v.sanitizationPolicy = v.sanitizationPolicy.replace(/Deep cleaned/gi, 'Cleaned');
          }
          memoryVehicles.set(v.id, v);
        }
      }
      if (Array.isArray(data.bookings)) {
        memoryBookings.clear();
        for (const b of data.bookings) {
          if (DEMO_BOOKING_IDS.has(b.id) || DEMO_VEHICLE_IDS.has(b.vehicleId)) continue;
          memoryBookings.set(b.id, b);
        }
      }
    }
  } catch (err) {
    console.warn('Error loading store from disk:', err);
  }
};

let dealerLocalWriteQueue = Promise.resolve();

const writeLocalStore = () => {
  const data = {
    dealers: Array.from(memoryDealers.values()),
    vehicles: Array.from(memoryVehicles.values()).map(v => ({
      ...v,
      sanitizationPolicy: v.sanitizationPolicy && v.sanitizationPolicy.includes('Deep cleaned')
        ? v.sanitizationPolicy.replace(/Deep cleaned/gi, 'Cleaned')
        : v.sanitizationPolicy
    })),
    bookings: Array.from(memoryBookings.values()),
  };
  const payload = JSON.stringify(data, null, 2);
  dealerLocalWriteQueue = dealerLocalWriteQueue.then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    await fs.promises.writeFile(tmp, payload, 'utf-8');
    await fs.promises.rename(tmp, STORE_FILE);
  }).catch((err) => {
    console.warn('Error saving store to disk:', err);
  });
};

// Initialize from disk
loadStoreFromDisk();

function currentMarketplaceRecords(): MarketplaceRecord[] {
  return [
    ...Array.from(memoryDealers, ([id, data]) => ({ scope: 'dealer' as const, id, data })),
    ...Array.from(memoryVehicles, ([id, data]) => ({ scope: 'vehicle' as const, id, data })),
    ...Array.from(memoryBookings, ([id, data]) => ({ scope: 'booking' as const, id, data })),
  ];
}

const recordKey = ({ scope, id }: { scope: string; id: string }) => `${scope}:${id}`;
let persisted = new Map<string, { record: MarketplaceRecord; json: string }>();
let lastRefresh = 0;
let version = 0;
let refresh: Promise<void> | undefined;
let writeQueue = Promise.resolve();

export async function refreshMarketplace(force = false) {
  if (!usesMarketplaceDatabase || (!force && Date.now() - lastRefresh < 400)) return;
  refresh ??= (async () => {
    await writeQueue;
    const revision = version;
    let records = await Promise.race([
      readMarketplaceRecords(),
      new Promise<MarketplaceRecord[]>((_, reject) =>
        setTimeout(() => reject(new Error('Marketplace DB refresh timeout')), lastRefresh === 0 ? 12000 : 2500)
      ),
    ]);
    if (lastRefresh === 0 && records.length === 0) {
      const legacy = await readLegacyMarketplaceRecords();
      const initial = new Map([...legacy, ...currentMarketplaceRecords()].map(record => [recordKey(record), record]));
      await seedMarketplaceRecords(Array.from(initial.values()));
      records = await readMarketplaceRecords();
    }
    if (revision !== version) return;
    memoryDealers.clear();
    memoryVehicles.clear();
    memoryBookings.clear();
    for (const { scope, id, data } of records) {
      if (scope === 'dealer') memoryDealers.set(id, data as InMemoryDealer);
      if (scope === 'vehicle') memoryVehicles.set(id, data as InMemoryVehicle);
      if (scope === 'booking') memoryBookings.set(id, data as InMemoryBooking);
    }
    persisted = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
    lastRefresh = Date.now();
  })().catch(error => {
    console.warn('[Marketplace] Could not refresh PostgreSQL state:', error?.message);
  }).finally(() => {
    refresh = undefined;
  });
  await refresh;
}

export function saveStoreToDisk() {
  if (!usesMarketplaceDatabase) {
    writeLocalStore();
    return Promise.resolve();
  }
  version++;
  const write = writeQueue.then(async () => {
    const records = currentMarketplaceRecords();
    const next = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
    const changes: MarketplaceChange[] = [];
    for (const [key, entry] of next) {
      if (persisted.get(key)?.json !== entry.json) changes.push(entry.record);
    }
    for (const [key, { record }] of persisted) {
      if (!next.has(key)) changes.push({ scope: record.scope, id: record.id, data: null });
    }
    await writeMarketplaceChanges(changes);
    for (const change of changes) {
      const key = recordKey(change);
      const saved = next.get(key);
      if (saved) persisted.set(key, saved);
      else persisted.delete(key);
    }
    setImmediate(writeLocalStore);
  });
  writeQueue = write.catch(error => {
    console.warn('[Marketplace] Could not save PostgreSQL state:', error?.message);
  });
  return write;
}

router.use(async (req: Request, _res: Response, next) => {
  if (req.path !== '/search') {
    const fresh = refreshMarketplace();
    // Reading: this server already holds the data, so a slow database never keeps someone waiting. Changes still wait for it.
    await (req.method === 'GET' && marketplaceAvailable() ? atMost(fresh, 200) : fresh);
  }
  next();
});

export function marketplaceAvailable() {
  return !usesMarketplaceDatabase || lastRefresh > 0;
}

function isPublishedVehicle(vehicle: InMemoryVehicle) {
  return (!vehicle.listingStatus || vehicle.listingStatus === 'APPROVED')
    && String(vehicle.availabilityStatus || '').toUpperCase() !== 'UNLISTED';
}

function isRestricted(status?: string) {
  return status === 'MAINTENANCE' || status === 'NOT_AVAILABLE';
}

function validUnavailableDates(value: any): value is Pick<RentalDates, 'startDate' | 'endDate'> {
  return value && [value.startDate, value.endDate].every(date =>
    typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(rentalBoundary(date)))
    && value.startDate <= value.endDate;
}

function canListVehicle(vehicle: InMemoryVehicle, dates?: RentalDates) {
  if (!isPublishedVehicle(vehicle)) return false;
  if (!isRestricted(vehicle.availabilityStatus)) return true;
  if (!validUnavailableDates(vehicle.unavailableDates)) return false;
  return !dates?.startDate || !rentalDatesOverlap(vehicle.unavailableDates, { ...dates, endDate: dates.endDate || dates.startDate });
}

function vehicleAvailability(vehicleId: string, dates: RentalDates) {
  const bookedDates = Array.from(memoryBookings.values())
    .filter(booking => booking.vehicleId === vehicleId && !['CANCELLED', 'COMPLETED'].includes(booking.status)
      && rentalBoundary(booking.endDate, booking.endTime, true) > Date.now())
    .map(({ startDate, endDate, startTime, endTime }) => ({ startDate, endDate, startTime, endTime }))
    .sort((left, right) => rentalBoundary(left.startDate, left.startTime) - rentalBoundary(right.startDate, right.startTime));
  return {
    bookedDates,
    isBooked: Boolean(dates.startDate && dates.endDate && bookedDates.some(booking => rentalDatesOverlap(dates, booking))),
  };
}

export const calculateHaversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

export const getDealerId = (req: Request): string => {
  const branchId = req.headers['x-branch-id'] || req.headers['x-dealer-id'] || req.body?.branchId || req.body?.dealerId || (req.query?.branchId as string);
  const userId = (req as any).userId;
  const userEmail = (req as any).userEmail;
  const cleanEmail = (userEmail || '').trim().toLowerCase();

  if (!userId && !cleanEmail) {
    return 'dealer-guest';
  }

  if (branchId && typeof branchId === 'string' && branchId.trim()) {
    const trimmed = branchId.trim();
    if (memoryDealers.has(trimmed)) {
      const d = memoryDealers.get(trimmed)!;
      const dEmail = (d.email || '').trim().toLowerCase();
      if ((userId && d.userId === userId) || (cleanEmail && dEmail === cleanEmail)) {
        return trimmed;
      }
    }
  }

  if (userId || cleanEmail) {
    if (userId && memoryDealers.has(`dealer-${userId}`)) {
      return `dealer-${userId}`;
    }
    for (const d of memoryDealers.values()) {
      const dEmail = (d.email || '').trim().toLowerCase();
      if ((userId && d.userId === userId) || (cleanEmail && dEmail === cleanEmail)) {
        return d.id;
      }
    }
    if (userId) return `dealer-${userId}`;
  }

  return 'dealer-guest';
};

/** True only when this shop belongs to the signed-in account. */
function ownsDealer(dealer: InMemoryDealer | undefined, req: Request): boolean {
  if (!dealer) return false;
  const userId = (req as any).userId;
  const email = String((req as any).userEmail || '').trim().toLowerCase();
  return Boolean((userId && dealer.userId === userId) || (email && dealer.email?.trim().toLowerCase() === email));
}

// Auth Middleware
export const authenticateDealerUser = (req: Request, res: Response, next: Function) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    (req as any).userId = undefined;
    return next();
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
    (req as any).userId = decoded.id;
    (req as any).userEmail = decoded.email;
    next();
  } catch (err) {
    (req as any).userId = undefined;
    next();
  }
};

const legacyDealerMissCache = new Map<string, number>();
const LEGACY_MISS_TTL_MS = 5 * 60 * 1000;

/**
 * Universal lookup helper to resolve if an authenticated user owns an approved dealer account
 */
export const findDealerForUser = async (
  userId?: string,
  userEmail?: string
): Promise<{ isDealer: boolean; isPendingReview?: boolean; dealer?: any }> => {
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  if (!userId && !cleanEmail) {
    return { isDealer: false };
  }

  await refreshMarketplace();
  // The marketplace records include branch-specific data and status.
  let pendingDealer: InMemoryDealer | undefined;
  let rejectedDealer: InMemoryDealer | undefined;
  for (const dealer of memoryDealers.values()) {
    const dEmail = (dealer.email || '').trim().toLowerCase();
    const isOwner = (userId && dealer.userId === userId) || (cleanEmail && dEmail === cleanEmail);
    if (isOwner) {
      if (dealer.applicationStatus === 'APPROVED') {
        const vehicles = Array.from(memoryVehicles.values()).filter(v => v.dealerId === dealer.id);
        return {
          isDealer: true,
          isPendingReview: false,
          dealer: {
            ...dealer,
            email: dealer.email || cleanEmail,
            rating: typeof dealer.rating === 'number' ? dealer.rating : 0,
            ratingCount: typeof dealer.ratingCount === 'number' ? dealer.ratingCount : 0,
            applicationStatus: 'APPROVED',
            vehicles,
            vehicleCount: vehicles.length
          }
        };
      } else if (dealer.applicationStatus === 'PENDING_REVIEW') {
        pendingDealer ??= dealer;
      } else if (dealer.applicationStatus === 'REJECTED') {
        rejectedDealer ??= dealer;
      }
    }
  }

  if (pendingDealer) {
    const vehicles = Array.from(memoryVehicles.values()).filter(v => v.dealerId === pendingDealer.id);
    return {
      isDealer: false,
      isPendingReview: true,
      dealer: {
        ...pendingDealer,
        email: pendingDealer.email || cleanEmail,
        rating: typeof pendingDealer.rating === 'number' ? pendingDealer.rating : 0,
        ratingCount: typeof pendingDealer.ratingCount === 'number' ? pendingDealer.ratingCount : 0,
        vehicles,
        vehicleCount: vehicles.length
      }
    };
  }

  if (rejectedDealer) {
    const vehicles = Array.from(memoryVehicles.values()).filter(v => v.dealerId === rejectedDealer.id);
    return {
      isDealer: false,
      isPendingReview: false,
      dealer: {
        ...rejectedDealer,
        email: rejectedDealer.email || cleanEmail,
        rating: typeof rejectedDealer.rating === 'number' ? rejectedDealer.rating : 0,
        ratingCount: typeof rejectedDealer.ratingCount === 'number' ? rejectedDealer.ratingCount : 0,
        vehicles,
        vehicleCount: vehicles.length
      }
    };
  }

  // Fall back to the original relational records only if not recently checked as non-dealer.
  const missKey = `${userId || ''}:${cleanEmail}`;
  const lastMiss = legacyDealerMissCache.get(missKey) || 0;
  if (Date.now() - lastMiss > LEGACY_MISS_TTL_MS) {
    try {
      const orConditions: any[] = [];
      if (userId) {
        orConditions.push({ userId });
      }
      if (cleanEmail) {
        orConditions.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
        orConditions.push({ user: { email: { equals: cleanEmail, mode: 'insensitive' } } });
      }

      if (orConditions.length > 0) {
        const dbDealer = await (prisma as any).dealer?.findFirst({
          where: { OR: orConditions },
          include: {
            vehicles: { select: { id: true } }
          }
        });

        if (dbDealer) {
          legacyDealerMissCache.delete(missKey);
          if (dbDealer.applicationStatus === 'APPROVED') {
            return {
              isDealer: true,
              isPendingReview: false,
              dealer: {
                ...dbDealer,
                email: dbDealer.email || cleanEmail,
                applicationStatus: 'APPROVED',
                vehicleCount: dbDealer.vehicles?.length || 0
              }
            };
          } else if (dbDealer.applicationStatus === 'PENDING_REVIEW') {
            return {
              isDealer: false,
              isPendingReview: true,
              dealer: {
                ...dbDealer,
                email: dbDealer.email || cleanEmail,
                applicationStatus: 'PENDING_REVIEW',
                vehicleCount: dbDealer.vehicles?.length || 0
              }
            };
          }
        }
      }
      if (legacyDealerMissCache.size >= 500) legacyDealerMissCache.clear();
      legacyDealerMissCache.set(missKey, Date.now());
    } catch (e) {
      // No usable legacy record.
    }
  }

  return { isDealer: false };
};

/**
 * GET /api/dealer/me
 * Retrieves dealer profile for the authenticated user and active branch
 */
router.get('/me', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  const userEmail = (req as any).userEmail;

  if (!userId && !userEmail) {
    return res.json({
      success: true,
      isDealer: false,
      dealer: null,
      message: 'Unauthenticated'
    });
  }

  const result = await findDealerForUser(userId, userEmail);
  if (result.isDealer && result.dealer) {
    return res.json({
      success: true,
      isDealer: true,
      isPendingReview: false,
      dealer: result.dealer
    });
  }

  if (result.isPendingReview && result.dealer) {
    return res.json({
      success: true,
      isDealer: false,
      isPendingReview: true,
      dealer: result.dealer
    });
  }

  // Not registered as dealer
  return res.json({
    success: true,
    isDealer: false,
    isPendingReview: false,
    dealer: null,
    message: 'User is not currently registered as a dealer'
  });
});

/**
 * GET /api/dealer/branches
 * Retrieves all branches/shops owned by the authenticated dealer user
 */
router.get('/branches', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  const userEmail = (req as any).userEmail;
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  const currentId = getDealerId(req);

  const branchesMap = new Map<string, InMemoryDealer>();

  // 1. Find all dealers strictly belonging to this userId or userEmail
  if (userId || cleanEmail) {
    for (const d of memoryDealers.values()) {
      if (d.applicationStatus === 'DRAFT') continue;
      const dEmail = (d.email || '').trim().toLowerCase();
      if ((userId && d.userId === userId) || (cleanEmail && dEmail === cleanEmail)) {
        branchesMap.set(d.id, d);
      }
    }
  }

  // 2. Also ensure current active branch is included if it belongs to this user
  if (currentId && memoryDealers.has(currentId)) {
    const d = memoryDealers.get(currentId)!;
    const dEmail = (d.email || '').trim().toLowerCase();
    if (d.applicationStatus !== 'DRAFT' && (!userId || d.userId === userId || (cleanEmail && dEmail === cleanEmail))) {
      branchesMap.set(d.id, d);
    }
  }

  const branches = Array.from(branchesMap.values()).map(d => {
    const vehicles = Array.from(memoryVehicles.values()).filter(v => v.dealerId === d.id);
    return {
      id: d.id,
      userId: d.userId,
      businessName: d.businessName,
      country: d.country,
      street: d.street,
      city: d.city,
      state: d.state,
      pincode: d.pincode,
      addressConfirmed: d.addressConfirmed,
      fullAddress: d.fullAddress || [d.street, d.city, d.state].filter(Boolean).join(', '),
      latitude: d.latitude,
      longitude: d.longitude,
      shopPhoto: d.shopPhoto,
      rating: typeof d.rating === 'number' ? d.rating : 0,
      ratingCount: typeof d.ratingCount === 'number' ? d.ratingCount : 0,
      applicationStatus: d.applicationStatus || 'PENDING_REVIEW',
      vehicleCount: vehicles.length
    };
  });

  return res.json({
    success: true,
    branches
  });
});

/**
 * POST /api/dealer/branches/discard-draft
 * Discards an in-progress draft branch
 */
router.post('/branches/discard-draft', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  const cleanEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const { branchId } = req.body;
  if (branchId && typeof branchId === 'string') {
    const d = memoryDealers.get(branchId);
    const isOwner = Boolean(d && ((d.userId && d.userId === userId) || (cleanEmail && d.email?.trim().toLowerCase() === cleanEmail)));
    if (d && isOwner && d.applicationStatus === 'DRAFT') {
      memoryDealers.delete(branchId);
      for (const [vId, v] of memoryVehicles.entries()) {
        if (v.dealerId === branchId) {
          memoryVehicles.delete(vId);
        }
      }
      await saveStoreToDisk();
    }
  }
  return res.json({ success: true, message: 'Draft branch discarded' });
});

/**
 * DELETE /api/dealer/branches/:id
 * Permanently deletes a dealer branch and its associated vehicles
 */
router.delete('/branches/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  const cleanEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const branchId = String(req.params.id);
  if (!branchId) {
    return res.status(400).json({ success: false, message: 'Branch ID required' });
  }
  const existing = memoryDealers.get(branchId);
  if (!existing || !((existing.userId && existing.userId === userId) || (cleanEmail && existing.email?.trim().toLowerCase() === cleanEmail))) {
    return res.status(404).json({ success: false, message: 'Branch not found' });
  }

  memoryDealers.delete(branchId);

  // Delete all vehicles belonging to this branch
  for (const [vId, v] of memoryVehicles.entries()) {
    if (v.dealerId === branchId) {
      memoryVehicles.delete(vId);
    }
  }

  // Delete bookings for this branch
  const removedBookings: InMemoryBooking[] = [];
  for (const [bId, b] of memoryBookings.entries()) {
    if (b.dealerId === branchId) {
      memoryBookings.delete(bId);
      removedBookings.push(b);
    }
  }

  await saveStoreToDisk();
  removedBookings.forEach(alertShopClosed);

  return res.json({
    success: true,
    message: 'Branch and associated vehicles deleted successfully'
  });
});

/**
 * Permanently purges all data for a dealer and optionally the user account across:
 * - PostgreSQL Prisma (User, Dealer, Vehicles, IdentityDocs, Reviews, Bookings, OTP)
 * - In-Memory Stores (memoryDealers, memoryVehicles, memoryBookings)
 * - store.json on disk
 */
export const purgeDealerAndUserData = async (
  userId?: string,
  userEmail?: string,
  purgeUserRecord: boolean = true
): Promise<void> => {
  await refreshMarketplace(true);
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  const dealerIds = new Set<string>();

  // 1. Gather all associated dealer IDs from memory
  for (const [id, d] of memoryDealers.entries()) {
    if (
      (userId && d.userId === userId) ||
      (cleanEmail && (d.email || '').trim().toLowerCase() === cleanEmail)
    ) {
      dealerIds.add(id);
    }
  }

  // 2. Gather all associated dealer IDs from PostgreSQL Prisma
  try {
    const orConditions: any[] = [];
    if (userId) orConditions.push({ userId });
    if (cleanEmail) {
      orConditions.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
      orConditions.push({ user: { email: { equals: cleanEmail, mode: 'insensitive' } } });
    }
    if (orConditions.length > 0) {
      const dbDealers = await (prisma as any).dealer?.findMany({
        where: { OR: orConditions },
        select: { id: true }
      });
      if (Array.isArray(dbDealers)) {
        for (const d of dbDealers) {
          if (d.id) dealerIds.add(d.id);
        }
      }
    }
  } catch (err) {
    console.warn('Error fetching dealer IDs for purge:', err);
  }

  const allDealerIds = Array.from(dealerIds);

  // 3. Purge from PostgreSQL Prisma
  try {
    if (allDealerIds.length > 0) {
      await (prisma as any).review?.deleteMany({ where: { dealerId: { in: allDealerIds } } }).catch(() => {});
      await (prisma as any).booking?.deleteMany({ where: { dealerId: { in: allDealerIds } } }).catch(() => {});
      await (prisma as any).vehicle?.deleteMany({ where: { dealerId: { in: allDealerIds } } }).catch(() => {});
      await (prisma as any).dealerIdentityDoc?.deleteMany({ where: { dealerId: { in: allDealerIds } } }).catch(() => {});
      await (prisma as any).identityDoc?.deleteMany({ where: { dealerId: { in: allDealerIds } } }).catch(() => {});
      await (prisma as any).dealer?.deleteMany({ where: { id: { in: allDealerIds } } }).catch(() => {});
    }

    if (userId || cleanEmail) {
      const moreDealers = await (prisma as any).dealer?.findMany({
        where: {
          OR: [
            ...(userId ? [{ userId }] : []),
            ...(cleanEmail ? [
              { email: { equals: cleanEmail, mode: 'insensitive' } },
              { user: { email: { equals: cleanEmail, mode: 'insensitive' } } }
            ] : [])
          ]
        },
        select: { id: true }
      }).catch(() => []);

      const moreIds = Array.isArray(moreDealers) ? moreDealers.map((d: any) => d.id).filter(Boolean) : [];
      if (moreIds.length > 0) {
        await (prisma as any).review?.deleteMany({ where: { dealerId: { in: moreIds } } }).catch(() => {});
        await (prisma as any).booking?.deleteMany({ where: { dealerId: { in: moreIds } } }).catch(() => {});
        await (prisma as any).vehicle?.deleteMany({ where: { dealerId: { in: moreIds } } }).catch(() => {});
        await (prisma as any).dealerIdentityDoc?.deleteMany({ where: { dealerId: { in: moreIds } } }).catch(() => {});
        await (prisma as any).dealer?.deleteMany({ where: { id: { in: moreIds } } }).catch(() => {});
      }

      await (prisma as any).dealer?.deleteMany({
        where: {
          OR: [
            ...(userId ? [{ userId }] : []),
            ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' } }] : [])
          ]
        }
      }).catch(() => {});
    }

    if (purgeUserRecord) {
      // Delete user's bookings (as customer or dealer)
      await (prisma as any).booking?.deleteMany({
        where: {
          OR: [
            ...(allDealerIds.length > 0 ? [{ dealerId: { in: allDealerIds } }] : []),
            ...(userId ? [{ userId }] : []),
            ...(cleanEmail ? [{ customerEmail: { equals: cleanEmail, mode: 'insensitive' } }] : [])
          ]
        }
      }).catch(() => {});

      if (userId || cleanEmail) {
        await (prisma as any).oTP?.deleteMany({
          where: {
            OR: [
              ...(userId ? [{ userId }] : []),
              ...(cleanEmail ? [{ email: cleanEmail }] : [])
            ]
          }
        }).catch(() => {});
      }

      await (prisma as any).user?.deleteMany({
        where: {
          OR: [
            ...(userId ? [{ id: userId }] : []),
            ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' } }] : [])
          ]
        }
      }).catch(() => {});
    } else if (userId || cleanEmail) {
      // Revert user role back to CUSTOMER
      await (prisma as any).user?.updateMany({
        where: {
          OR: [
            ...(userId ? [{ id: userId }] : []),
            ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' } }] : [])
          ]
        },
        data: { role: 'CUSTOMER' }
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('Prisma purge error:', err);
  }

  // 4. Purge from In-Memory Maps
  for (const id of allDealerIds) {
    memoryDealers.delete(id);
  }
  for (const [id, d] of memoryDealers.entries()) {
    if (
      (userId && (d.userId === userId || id === `dealer-${userId}` || id.includes(userId))) ||
      (cleanEmail && (d.email || '').trim().toLowerCase() === cleanEmail)
    ) {
      memoryDealers.delete(id);
    }
  }

  for (const [vId, v] of memoryVehicles.entries()) {
    if (allDealerIds.includes(v.dealerId) || (userId && v.dealerId === userId)) {
      memoryVehicles.delete(vId);
    }
  }

  const removedBookings: InMemoryBooking[] = [];
  if (purgeUserRecord) {
    for (const [bId, b] of memoryBookings.entries()) {
      if (
        allDealerIds.includes(b.dealerId) ||
        (userId && (b.dealerId === userId || b.userId === userId)) ||
        (cleanEmail && (b.customerEmail || '').trim().toLowerCase() === cleanEmail)
      ) {
        memoryBookings.delete(bId);
        removedBookings.push(b);
      }
    }
  } else {
    for (const [bId, b] of memoryBookings.entries()) {
      if (allDealerIds.includes(b.dealerId) || (userId && b.dealerId === userId)) {
        memoryBookings.delete(bId);
        removedBookings.push(b);
      }
    }
  }

  // 5. Purge from store.json file on disk
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const data = JSON.parse(raw);

      if (Array.isArray(data.dealers)) {
        data.dealers = data.dealers.filter((d: any) =>
          !allDealerIds.includes(d.id) &&
          !(userId && d.userId === userId) &&
          !(cleanEmail && (d.email || '').trim().toLowerCase() === cleanEmail)
        );
      }

      if (Array.isArray(data.vehicles)) {
        data.vehicles = data.vehicles.filter((v: any) =>
          !allDealerIds.includes(v.dealerId) &&
          !(userId && v.dealerId === userId)
        );
      }

      if (purgeUserRecord) {
        if (Array.isArray(data.bookings)) {
          data.bookings = data.bookings.filter((b: any) =>
            !allDealerIds.includes(b.dealerId) &&
            !(userId && (b.dealerId === userId || b.userId === userId)) &&
            !(cleanEmail && (b.customerEmail || '').trim().toLowerCase() === cleanEmail)
          );
        }
        if (Array.isArray(data.users)) {
          data.users = data.users.filter((u: any) =>
            !(userId && u.id === userId) &&
            !(cleanEmail && (u.email || '').trim().toLowerCase() === cleanEmail)
          );
        }
      } else {
        if (Array.isArray(data.bookings)) {
          data.bookings = data.bookings.filter((b: any) =>
            !allDealerIds.includes(b.dealerId) &&
            !(userId && b.dealerId === userId)
          );
        }
      }

      fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
    }
  } catch (err) {
    console.warn('Error purging store.json on disk:', err);
  }

  await saveStoreToDisk();

  // Tell the people left behind: the shop if its customer is gone, the customer if the shop is gone.
  for (const booking of removedBookings) {
    const shopLeft = allDealerIds.includes(booking.dealerId) || booking.dealerId === userId;
    if (!shopLeft) alertRentalCancelled(booking, memoryDealers.get(booking.dealerId));
    else if (!isCustomerBooking(booking, userId || '', cleanEmail)) alertShopClosed(booking);
  }
};

/**
 * DELETE /api/dealer/me
 * Permanently deletes the dealer account, associated vehicles, and data
 */
router.delete('/me', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  const userEmail = (req as any).userEmail;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const dId = getDealerId(req);

  try {
    await purgeDealerAndUserData(userId, userEmail, false);

    if (dId && memoryDealers.has(dId)) {
      memoryDealers.delete(dId);
    }
    if (memoryDealers.has('dealer-fallback_user_id')) {
      memoryDealers.delete('dealer-fallback_user_id');
    }

    await saveStoreToDisk();

    return res.json({
      success: true,
      message: 'Dealer account deleted successfully.'
    });
  } catch (err) {
    console.error('Error deleting dealer account:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete dealer account.' });
  }
});

async function blockIfAlreadyPoolingHost(req: Request, res: Response): Promise<boolean> {
  const userId = String((req as any).userId || '').trim();
  const userEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (await hasVerifiedPoolingProfile(userId, userEmail)) {
    res.status(409).json({
      success: false,
      code: 'HOST_ROLE_CONFLICT',
      message: 'This account is already registered for student pooling. Each account can host either rentals or pooling.'
    });
    return true;
  }
  return false;
}

/**
 * POST /api/dealer/onboarding/address
 * Step 1 & 2: Save business address and coordinates
 */
router.post('/onboarding/address', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const {
    businessName,
    country = 'India',
    flatHouse,
    street,
    landmark,
    locality,
    city,
    state,
    pincode,
    latitude,
    longitude,
    fullAddress,
    timingFrom,
    timingTo,
    shopTimings
  } = req.body;

  if (!businessName || !street || !city || !state || !/^[1-9]\d{5}$/.test(String(pincode ?? ''))) {
    return res.status(400).json({
      success: false,
      message: 'Business name, street, city, state, and PIN code are required.'
    });
  }

  if (latitude === undefined || longitude === undefined || isNaN(Number(latitude)) || isNaN(Number(longitude))) {
    return res.status(400).json({
      success: false,
      message: 'Precise map coordinates (latitude and longitude) are required.'
    });
  }

  const dealerId = getDealerId(req);
  const computedFullAddress = fullAddress || `${flatHouse ? flatHouse + ', ' : ''}${street}, ${landmark ? landmark + ', ' : ''}${locality ? locality + ', ' : ''}${city}, ${state} ${pincode}`;

  const existingDealer = memoryDealers.get(dealerId);

  const resolvedTimingFrom = timingFrom || existingDealer?.timingFrom;
  const resolvedTimingTo = timingTo || existingDealer?.timingTo;
  const resolvedShopTimings = shopTimings || (resolvedTimingFrom && resolvedTimingTo ? `${resolvedTimingFrom} - ${resolvedTimingTo}` : existingDealer?.shopTimings);

  const isBranch = Boolean(req.body?.branchId || req.headers['x-branch-id']);
  const isAlreadyApproved = existingDealer?.applicationStatus === 'APPROVED';
  const resolvedStatus = isAlreadyApproved ? 'APPROVED' : 'DRAFT';

  const cleanEmail = ((req as any).userEmail || existingDealer?.email || '').trim().toLowerCase();

  const dealerRecord: InMemoryDealer = {
    id: dealerId,
    userId: userId || existingDealer?.userId || 'current-user',
    email: cleanEmail || existingDealer?.email,
    ...existingDealer,
    businessName,
    country,
    timingFrom: resolvedTimingFrom,
    timingTo: resolvedTimingTo,
    shopTimings: resolvedShopTimings,
    closedDates: existingDealer?.closedDates || [],
    flatHouse,
    street,
    landmark,
    locality,
    city,
    state,
    pincode,
    fullAddress: computedFullAddress,
    addressConfirmed: req.body.addressConfirmed === true,
    latitude: Number(latitude),
    longitude: Number(longitude),
    applicationStatus: resolvedStatus,
    identityStatus: existingDealer?.identityStatus || 'NOT_SUBMITTED',
    locationStatus: 'APPROVED',
    shopPhoto: existingDealer?.shopPhoto,
    ownerName: existingDealer?.ownerName,
    phone: existingDealer?.phone,
    createdAt: existingDealer?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  memoryDealers.set(dealerId, dealerRecord);
  await saveStoreToDisk();

  try {
    if (userId && !isBranch) {
      await (prisma as any).dealer?.upsert({
        where: { userId },
        update: {
          businessName,
          country,
          flatHouse,
          street,
          landmark,
          locality,
          city,
          state,
          pincode,
          fullAddress: computedFullAddress,
          latitude: Number(latitude),
          longitude: Number(longitude),
          locationStatus: 'APPROVED',
          ...(cleanEmail ? { email: cleanEmail } : {})
        },
        create: {
          id: dealerId,
          userId,
          businessName,
          country,
          flatHouse,
          street,
          landmark,
          locality,
          city,
          state,
          pincode,
          fullAddress: computedFullAddress,
          latitude: Number(latitude),
          longitude: Number(longitude),
          locationStatus: 'APPROVED',
          ...(cleanEmail ? { email: cleanEmail } : {})
        }
      });
    }
  } catch (e) {
    // In-memory fallback is active
  }

  return res.json({
    success: true,
    message: 'Business address saved successfully',
    dealer: dealerRecord
  });
});

/**
 * POST /api/dealer/closed-dates
 * Sets or updates dealer shop closure / leave dates
 */
router.post(['/closed-dates', '/calendar/closed-dates'], authenticateDealerUser, async (req: Request, res: Response) => {
  if (!(req as any).userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const { closedDates } = req.body;
  if (!Array.isArray(closedDates)) {
    return res.status(400).json({ success: false, message: 'closedDates array required' });
  }

  const dealerId = getDealerId(req);
  const dealer = memoryDealers.get(dealerId);
  if (dealer) {
    dealer.closedDates = closedDates;
    dealer.updatedAt = new Date().toISOString();
    memoryDealers.set(dealerId, dealer);
    await saveStoreToDisk();
  }

  return res.json({
    success: true,
    message: 'Closed dates updated successfully',
    closedDates
  });
});

/**
 * POST /api/dealer/onboarding/identity
 * Step 3: Identity verification submission with OCR pipeline
 */
router.post('/onboarding/identity', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const {
    legalName,
    phone,
    upiId,
    dlNumber,
    dlFrontUrl,
    dlBackUrl,
    aadhaarNumber,
    aadhaarFrontUrl,
    aadhaarBackUrl,
    consentGiven
  } = req.body;

  if (!consentGiven) {
    return res.status(400).json({
      success: false,
      message: 'Explicit consent is required to process identity verification documents.'
    });
  }

  if (!legalName || !phone || !dlFrontUrl || !dlBackUrl || !aadhaarFrontUrl) {
    return res.status(400).json({
      success: false,
      message: 'Full legal name, phone, front & back images of Driving Licence, and Aadhaar are required.'
    });
  }
  const cleanUpi = String(upiId || '').trim();
  if (cleanUpi && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid UPI ID (e.g. name@okaxis).'
    });
  }

  // Run OCR verification pipeline on both documents
  const dlResult = await processDocumentOCR('DRIVING_LICENCE', dlFrontUrl, legalName, dlNumber);
  const aadhaarResult = await processDocumentOCR('AADHAAR', aadhaarFrontUrl, legalName, aadhaarNumber);

  const hasIssues = dlResult.status === 'ACTION_REQUIRED' || aadhaarResult.status === 'ACTION_REQUIRED';
  const overallIdentityStatus = hasIssues ? 'ACTION_REQUIRED' : 'PROCESSING';

  const dealerId = getDealerId(req);
  let dealer = memoryDealers.get(dealerId);
  if (dealer) {
    dealer.ownerName = legalName;
    dealer.phone = phone;
    if (cleanUpi) dealer.upiId = cleanUpi;
    dealer.identityStatus = overallIdentityStatus;
    (dealer as any).legalName = legalName;
    (dealer as any).upiId = cleanUpi || (dealer as any).upiId;
    (dealer as any).dlNumber = dlNumber;
    (dealer as any).dlFrontUrl = dlFrontUrl;
    (dealer as any).dlBackUrl = dlBackUrl;
    (dealer as any).aadhaarNumber = aadhaarNumber;
    (dealer as any).aadhaarFrontUrl = aadhaarFrontUrl;
    (dealer as any).aadhaarBackUrl = aadhaarBackUrl;
    dealer.updatedAt = new Date().toISOString();
    memoryDealers.set(dealerId, dealer);
    await saveStoreToDisk();
  }

  // Also persist to PostgreSQL Prisma
  try {
    const dbDealer = await (prisma as any).dealer?.findFirst({
      where: { OR: [{ id: dealerId }, ...(userId ? [{ userId }] : [])] }
    });
    if (dbDealer) {
      await (prisma as any).dealerIdentityDoc?.upsert({
        where: { dealerId: dbDealer.id },
        update: {
          legalName,
          phone,
          dlNumber: dlNumber || null,
          dlFrontUrl,
          dlBackUrl: dlBackUrl || null,
          aadhaarNumber: aadhaarNumber || null,
          aadhaarFrontUrl,
          aadhaarBackUrl: aadhaarBackUrl || null,
          consentGiven: true,
          ocrStatus: overallIdentityStatus
        },
        create: {
          dealerId: dbDealer.id,
          legalName,
          phone,
          dlNumber: dlNumber || null,
          dlFrontUrl,
          dlBackUrl: dlBackUrl || null,
          aadhaarNumber: aadhaarNumber || null,
          aadhaarFrontUrl,
          aadhaarBackUrl: aadhaarBackUrl || null,
          consentGiven: true,
          ocrStatus: overallIdentityStatus
        }
      });
    }
  } catch (err) {
    console.warn('Prisma identity doc save notice:', err);
  }

  return res.json({
    success: true,
    status: overallIdentityStatus,
    dlAnalysis: dlResult,
    aadhaarAnalysis: aadhaarResult,
    message: hasIssues
      ? 'Some document fields require your attention. Please review.'
      : 'Documents processed by OCR pipeline. Stored securely for verification review.'
  });
});

/**
 * POST /api/dealer/onboarding/shop-photo
 * Step 4: Add shop photo & submit for review
 */
router.post('/onboarding/shop-photo', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const userEmail = (req as any).userEmail ? String((req as any).userEmail).trim().toLowerCase() : undefined;
  const { shopPhoto } = req.body;

  if (!shopPhoto) {
    return res.status(400).json({
      success: false,
      message: 'Shop photograph is required.'
    });
  }

  const dealerId = getDealerId(req);
  let dealer = memoryDealers.get(dealerId);
  const isAlreadyApproved = dealer?.applicationStatus === 'APPROVED';
  // Completing all steps till shop photo puts dealer into PENDING_REVIEW for admin verification
  const resolvedStatus = isAlreadyApproved ? 'APPROVED' : 'PENDING_REVIEW';

  if (!dealer) {
    dealer = {
      id: dealerId,
      userId: userId || 'current-user',
      email: userEmail,
      businessName: 'After Brakes Partner',
      country: 'India',
      latitude: 12.8534106,
      longitude: 80.0680474,
      fullAddress: 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
      shopPhoto,
      applicationStatus: resolvedStatus,
      identityStatus: 'PROCESSING',
      locationStatus: 'APPROVED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  } else {
    dealer.shopPhoto = shopPhoto;
    dealer.applicationStatus = resolvedStatus;
    if (userEmail && !dealer.email) dealer.email = userEmail;
    dealer.updatedAt = new Date().toISOString();
  }
  memoryDealers.set(dealerId, dealer);
  await saveStoreToDisk();

  // Persist to PostgreSQL Prisma
  try {
    const orConds: any[] = [{ id: dealerId }];
    if (userId) orConds.push({ userId });
    if (userEmail) orConds.push({ email: userEmail });
    await (prisma as any).dealer?.updateMany({
      where: { OR: orConds },
      data: {
        shopPhoto,
        applicationStatus: resolvedStatus,
        ...(userEmail ? { email: userEmail } : {})
      }
    });
  } catch (err) {
    console.warn('Prisma shop photo update notice:', err);
  }

  return res.json({
    success: true,
    message: isAlreadyApproved ? 'Shop photo updated successfully.' : 'Currently under review, will let you know once its reviewed',
    applicationStatus: resolvedStatus,
    shopPhoto
  });
});

/**
 * POST /api/dealer/onboarding/submit-review
 * Explicitly marks dealer application as under review
 */
router.post('/onboarding/submit-review', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const dealerId = getDealerId(req);
  const userEmail = (req as any).userEmail ? String((req as any).userEmail).trim().toLowerCase() : undefined;

  let dealer = memoryDealers.get(dealerId);
  if (dealer) {
    if (dealer.applicationStatus !== 'APPROVED') {
      dealer.applicationStatus = 'PENDING_REVIEW';
      dealer.updatedAt = new Date().toISOString();
      memoryDealers.set(dealerId, dealer);
      await saveStoreToDisk();
    }
  }

  try {
    const orConds: any[] = [{ id: dealerId }];
    if (userId) orConds.push({ userId });
    if (userEmail) orConds.push({ email: userEmail });
    await (prisma as any).dealer?.updateMany({
      where: { OR: orConds },
      data: { applicationStatus: 'PENDING_REVIEW' }
    });
  } catch {}

  return res.json({
    success: true,
    message: 'Currently under review, will let you know once its reviewed',
    applicationStatus: 'PENDING_REVIEW'
  });
});

/**
 * POST /api/dealer/vehicles
 * Step 5: Add a new vehicle listing (Strictly requires APPROVED dealer status)
 */
router.post('/vehicles', authenticateDealerUser, async (req: Request, res: Response) => {
  if (!(req as any).userId) return res.status(401).json({ message: 'Sign in to list a vehicle.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Listings are temporarily unavailable.' });
  const dealerId = getDealerId(req);
  const dealer = memoryDealers.get(dealerId);

  // Strictly enforce admin verification before allowing vehicle listings
  if (!dealer || (dealer.applicationStatus !== 'APPROVED' && dealer.applicationStatus !== 'PENDING_REVIEW')) {
    return res.status(403).json({
      success: false,
      message: 'Complete your dealer onboarding before listing vehicles.'
    });
  }

  const {
    vehicleType = 'car',
    cc,
    manufacturer,
    model,
    variant = 'Mid',
    year,
    fuelType,
    transmission,
    seats = 5,
    rcNumber,
    rcDocUrl,
    odometer = 0,
    isSanitized = true,
    sanitizationPolicy,
    mileagePolicy = 'unlimited',
    includedKmPerDay,
    extraKmCharge,
    pricePerDay,
    photos = [],
    isDraft = false
  } = req.body;

  if (!manufacturer || !model || !year || !fuelType || !transmission || !pricePerDay) {
    return res.status(400).json({
      success: false,
      message: 'Manufacturer, model, year, fuel type, transmission, and daily price are required.'
    });
  }

  if (pricePerDay <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Daily rental price must be a positive number.'
    });
  }

  // Ensure dealer exists for this vehicle
  if (!memoryDealers.has(dealerId)) {
    memoryDealers.set(dealerId, {
      id: dealerId,
      userId: (req as any).userId || 'current-user',
      businessName: 'After Brakes Partner',
      country: 'India',
      city: 'Chennai',
      state: 'Tamil Nadu',
      fullAddress: 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
      latitude: 12.8534106,
      longitude: 80.0680474,
      applicationStatus: 'DRAFT',
      identityStatus: 'NOT_SUBMITTED',
      locationStatus: 'APPROVED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  const vehicleId = `veh-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const vehicleRecord: InMemoryVehicle = {
    id: vehicleId,
    dealerId,
    vehicleType: vehicleType === 'bike' ? 'bike' : 'car',
    cc: cc || '',
    manufacturer,
    model,
    variant: vehicleType === 'bike' ? '' : (variant || 'Mid'),
    year: Number(year),
    fuelType,
    transmission,
    seats: vehicleType === 'bike' ? 2 : Number(seats || 5),
    rcNumber: rcNumber || '',
    rcDocUrl,
    isSanitized: Boolean(isSanitized),
    sanitizationPolicy: sanitizationPolicy || (isSanitized ? 'Cleaned & Safety Checked' : 'Standard cleaning'),
    mileagePolicy: mileagePolicy as 'unlimited' | 'limited',
    includedKmPerDay: includedKmPerDay ? Number(includedKmPerDay) : undefined,
    extraKmCharge: extraKmCharge ? Number(extraKmCharge) : undefined,
    pricePerDay: Number(pricePerDay),
    discountedPrice: req.body.discountedPrice !== undefined && Number(req.body.discountedPrice) > 0 ? Number(req.body.discountedPrice) : undefined,
    depositAmount: req.body.depositAmount ? Number(req.body.depositAmount) : 0,
    hourlyRates: req.body.hourlyRates || undefined,
    photos: photos || [],
    listingStatus: isDraft ? 'DRAFT' : 'PENDING_REVIEW',
    availabilityStatus: 'AVAILABLE',
    airConditioning: req.body.airConditioning || (req.body.hasAc === false ? 'No' : 'Yes'),
    hasAc: req.body.hasAc !== undefined ? Boolean(req.body.hasAc) : req.body.airConditioning !== 'No',
    deliveryOption: vehicleType === 'bike' ? 'self_pickup' : req.body.deliveryOption || 'delivery_and_pickup',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  memoryVehicles.set(vehicleId, vehicleRecord);
  try {
    await saveStoreToDisk();
  } catch {
    memoryVehicles.delete(vehicleId);
    return res.status(503).json({ message: 'Could not save this listing. Please try again.' });
  }

  return res.json({
    success: true,
    message: isDraft ? 'Vehicle draft saved successfully.' : 'Vehicle listed successfully.',
    vehicle: vehicleRecord
  });
});

/**
 * GET /api/dealer/vehicles
 * Retrieve all vehicles owned by the authenticated dealer
 */
router.get('/vehicles', authenticateDealerUser, async (req: Request, res: Response) => {
  const dealerId = getDealerId(req);

  if (!(req as any).userId) return res.status(401).json({ message: 'Sign in to view listings.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Listings are temporarily unavailable.' });
  const dealerVehicles = Array.from(memoryVehicles.values()).filter(v => v.dealerId === dealerId && !DEMO_VEHICLE_IDS.has(v.id));

  return res.json({
    success: true,
    vehicles: dealerVehicles
  });
});

router.post('/vehicles/recover', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = req as Request & { userId?: string; userEmail?: string };
  if (!userId) return res.status(401).json({ message: 'Sign in to restore your listings.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Listings are temporarily unavailable.' });
  const dealerId = getDealerId(req);
  const dealer = memoryDealers.get(dealerId);
  const ownsBranch = dealer?.userId === userId || (userEmail && dealer?.email?.trim().toLowerCase() === userEmail.trim().toLowerCase());
  if (!ownsBranch || dealer?.applicationStatus !== 'APPROVED') {
    return res.status(403).json({ message: 'Select a verified branch to restore listings.' });
  }
  const candidates: Partial<InMemoryVehicle>[] = req.body?.vehicles;
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 25) {
    return res.status(400).json({ message: 'Select up to 25 saved listings to restore.' });
  }

  const existing = Array.from(memoryVehicles.values()).filter(vehicle => vehicle.dealerId === dealerId);
  const plates = new Set(existing.map(vehicle => String(vehicle.rcNumber || '').replace(/\s/g, '').toUpperCase()).filter(Boolean));
  const restored: InMemoryVehicle[] = [];
  const now = new Date().toISOString();
  for (const item of candidates) {
    if (!item || item.dealerId !== dealerId || typeof item.id !== 'string' || !/^veh-[\w-]{1,100}$/.test(item.id)
      || memoryVehicles.has(item.id) || DEMO_VEHICLE_IDS.has(item.id)
      || (item.listingStatus && item.listingStatus !== 'APPROVED')
      || typeof item.manufacturer !== 'string' || !item.manufacturer.trim() || typeof item.model !== 'string' || !item.model.trim()
      || typeof item.fuelType !== 'string' || typeof item.transmission !== 'string'
      || !Number.isFinite(Number(item.year)) || Number(item.year) < 1900
      || !Number.isFinite(Number(item.pricePerDay)) || Number(item.pricePerDay) <= 0) continue;
    const rcNumber = String(item.rcNumber || '').replace(/\s/g, '').toUpperCase();
    if (rcNumber && plates.has(rcNumber)) continue;
    const bike = item.vehicleType === 'bike';
    const vehicle: InMemoryVehicle = {
      id: item.id,
      dealerId,
      vehicleType: bike ? 'bike' : 'car',
      cc: typeof item.cc === 'string' || typeof item.cc === 'number' ? item.cc : undefined,
      manufacturer: item.manufacturer.trim(),
      model: item.model.trim(),
      variant: typeof item.variant === 'string' ? item.variant : '',
      year: Number(item.year),
      fuelType: item.fuelType,
      transmission: item.transmission,
      seats: bike ? 2 : Number(item.seats) || 5,
      rcNumber,
      isSanitized: item.isSanitized ?? true,
      mileagePolicy: item.mileagePolicy === 'limited' ? 'limited' : 'unlimited',
      includedKmPerDay: Number(item.includedKmPerDay) || undefined,
      extraKmCharge: Number(item.extraKmCharge) || undefined,
      pricePerDay: Number(item.pricePerDay),
      discountedPrice: Number(item.discountedPrice) > 0 && Number(item.discountedPrice) < Number(item.pricePerDay) ? Number(item.discountedPrice) : undefined,
      depositAmount: Math.max(0, Number(item.depositAmount) || 0),
      hourlyRates: item.hourlyRates && typeof item.hourlyRates === 'object' ? item.hourlyRates : undefined,
      photos: Array.isArray(item.photos) ? item.photos.filter(photo => typeof photo === 'string'
        && (/^https:\/\//.test(photo) || /^data:image\/(jpeg|png|webp);base64,/.test(photo))).slice(0, 10) : [],
      listingStatus: 'APPROVED',
      availabilityStatus: item.availabilityStatus === 'MAINTENANCE' || item.availabilityStatus === 'NOT_AVAILABLE' ? item.availabilityStatus : 'AVAILABLE',
      unavailableDates: isRestricted(item.availabilityStatus) && validUnavailableDates(item.unavailableDates)
        ? { startDate: item.unavailableDates.startDate, endDate: item.unavailableDates.endDate } : null,
      bikeDeliveryEnabled: bike && item.bikeDeliveryEnabled === true,
      deliveryOption: item.deliveryOption === 'self_pickup' ? 'self_pickup' : 'delivery_and_pickup',
      hasAc: item.hasAc !== false && item.airConditioning !== 'No',
      createdAt: now,
      updatedAt: now,
    };
    if (rcNumber) plates.add(rcNumber);
    restored.push(vehicle);
    memoryVehicles.set(vehicle.id, vehicle);
  }

  if (!restored.length) return res.status(409).json({ message: 'There are no eligible saved listings to restore for this branch.' });
  try {
    await saveStoreToDisk();
    return res.json({ success: true, vehicles: [...existing, ...restored] });
  } catch {
    for (const vehicle of restored) memoryVehicles.delete(vehicle.id);
    return res.status(503).json({ message: 'Could not restore the listings. Please try again.' });
  }
});

/**
 * PUT /api/dealer/vehicles/:id
 * Edit a vehicle owned by the dealer
 */
router.put('/vehicles/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  const vehicleId = String(req.params.id);
  const vehicle = memoryVehicles.get(vehicleId);

  if (!(req as any).userId || !vehicle || vehicle.dealerId !== getDealerId(req)) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found.'
    });
  }

  // Update allowed fields
  if (!(req as any).userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  const updates = req.body || {};
  if ('pricePerDay' in updates && (!Number.isFinite(Number(updates.pricePerDay)) || Number(updates.pricePerDay) <= 0)) {
    return res.status(400).json({
      success: false,
      message: 'Price per day must be positive.'
    });
  }

  const changesAvailability = 'availabilityStatus' in updates || 'unavailableDates' in updates;
  const apply = (current: InMemoryVehicle | undefined, bookings: InMemoryBooking[]) => {
    if (!current || current.dealerId !== vehicle.dealerId) return { status: 404, message: 'Vehicle not found.' };
    const status = 'availabilityStatus' in updates ? updates.availabilityStatus : current.availabilityStatus;
    let range = current.unavailableDates ?? null;
    if (changesAvailability) {
      if (!['AVAILABLE', 'MAINTENANCE', 'NOT_AVAILABLE', 'BOOKED'].includes(status)) {
        return { status: 400, message: 'Select a valid availability status.' };
      }
      if (isRestricted(status)) {
        if (!validUnavailableDates(updates.unavailableDates)) {
          return { status: 400, message: 'Select a valid From and To date.' };
        }
        range = { startDate: updates.unavailableDates.startDate, endDate: updates.unavailableDates.endDate };
        if (bookings.some(booking => !['CANCELLED', 'COMPLETED'].includes(booking.status) && rentalDatesOverlap(range!, booking))) {
          return { status: 409, message: 'An existing booking overlaps these dates. Choose another range.' };
        }
      } else {
        range = null;
      }
    }
    if ('deliveryOption' in updates && !['self_pickup', 'delivery_and_pickup'].includes(updates.deliveryOption)) {
      return { status: 400, message: 'Select a valid handover option.' };
    }
    const bikeDeliveryEnabled = current.vehicleType === 'bike' && ('deliveryOption' in updates
      ? updates.deliveryOption === 'delivery_and_pickup' : current.bikeDeliveryEnabled === true);
    const updated: InMemoryVehicle = {
      ...current,
      ...(typeof updates.manufacturer === 'string' && updates.manufacturer.trim() ? { manufacturer: updates.manufacturer.trim() } : {}),
      ...(typeof updates.model === 'string' && updates.model.trim() ? { model: updates.model.trim() } : {}),
      ...('variant' in updates ? { variant: String(updates.variant || '') } : {}),
      ...('year' in updates && Number.isFinite(Number(updates.year)) ? { year: Number(updates.year) } : {}),
      ...(typeof updates.fuelType === 'string' ? { fuelType: updates.fuelType } : {}),
      ...(typeof updates.transmission === 'string' ? { transmission: updates.transmission } : {}),
      ...('seats' in updates && Number.isFinite(Number(updates.seats)) ? { seats: Number(updates.seats) } : {}),
      ...('rcNumber' in updates ? { rcNumber: String(updates.rcNumber || '').trim().toUpperCase() } : {}),
      ...('airConditioning' in updates ? { airConditioning: updates.airConditioning } : {}),
      ...('hasAc' in updates ? { hasAc: Boolean(updates.hasAc) } : {}),
      ...('pricePerDay' in updates ? { pricePerDay: Number(updates.pricePerDay) } : {}),
      ...('discountedPrice' in updates ? { discountedPrice: updates.discountedPrice === null || Number(updates.discountedPrice) <= 0 ? undefined : Number(updates.discountedPrice) } : {}),
      ...('depositAmount' in updates ? { depositAmount: Number(updates.depositAmount) || 0 } : {}),
      ...('hourlyRates' in updates ? { hourlyRates: updates.hourlyRates } : {}),
      ...('isSanitized' in updates ? { isSanitized: Boolean(updates.isSanitized) } : {}),
      ...('mileagePolicy' in updates ? { mileagePolicy: updates.mileagePolicy } : {}),
      ...('includedKmPerDay' in updates ? { includedKmPerDay: updates.includedKmPerDay === null ? undefined : Number(updates.includedKmPerDay) } : {}),
      ...('extraKmCharge' in updates ? { extraKmCharge: updates.extraKmCharge === null ? undefined : Number(updates.extraKmCharge) } : {}),
      ...('deliveryOption' in updates ? { deliveryOption: updates.deliveryOption } : {}),
      ...(Array.isArray(updates.photos) ? { photos: updates.photos } : {}),
      bikeDeliveryEnabled,
      availabilityStatus: status,
      unavailableDates: range,
      listingStatus: current.listingStatus || 'PENDING_REVIEW',
      id: current.id,
      dealerId: current.dealerId,
      updatedAt: new Date().toISOString()
    };
    return { vehicle: updated };
  };

  try {
    const result = usesMarketplaceDatabase
      ? await updateMarketplaceVehicle<InMemoryVehicle, InMemoryBooking>(vehicleId, apply)
      : apply(vehicle, Array.from(memoryBookings.values()).filter(booking => booking.vehicleId === vehicleId));
    if (!result.vehicle) return res.status(result.status ?? 409).json({ success: false, message: result.message });
    memoryVehicles.set(vehicleId, result.vehicle);
    version++;
    if (usesMarketplaceDatabase) {
      const record = { scope: 'vehicle' as const, id: vehicleId, data: result.vehicle };
      persisted.set(recordKey(record), { record, json: JSON.stringify(result.vehicle) });
      setImmediate(writeLocalStore);
    } else {
      writeLocalStore();
    }
    return res.json({ success: true, message: 'Vehicle listing updated successfully.', vehicle: result.vehicle });
  } catch {
    return res.status(503).json({ success: false, message: 'Could not save the listing. Please try again.' });
  }
});

/**
 * DELETE /api/dealer/vehicles/:id
 * Delete a vehicle listing owned by the dealer
 */
router.delete('/vehicles/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  if (!(req as any).userId) return res.status(401).json({ message: 'Sign in to remove a listing.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Listings are temporarily unavailable.' });
  const vehicleId = String(req.params.id);
  const vehicle = memoryVehicles.get(vehicleId);
  if (!vehicle || vehicle.dealerId !== getDealerId(req)) {
    return res.status(404).json({ success: false, message: 'Vehicle not found.' });
  }

  memoryVehicles.delete(vehicleId);
  try {
    await saveStoreToDisk();
  } catch {
    memoryVehicles.set(vehicleId, vehicle);
    return res.status(503).json({ message: 'Could not remove this listing. Please try again.' });
  }
  return res.json({ success: true, message: 'Vehicle listing deleted successfully.' });
});

/**
 * POST /api/dealer/onboarding/payout
 * Save dealer payout bank details & PAN
 */
router.post('/onboarding/payout', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  const cleanEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const dealerId = getDealerId(req);
  const { accountHolderName, accountNumber, ifscCode, panNumber, branchId } = req.body;

  if (!accountHolderName || !accountNumber || !ifscCode || !panNumber) {
    return res.status(400).json({
      success: false,
      message: 'Please enter all of the required fields.'
    });
  }

  let targetId = dealerId;
  if (branchId && typeof branchId === 'string') {
    const branchDealer = memoryDealers.get(branchId);
    if (branchDealer && (branchDealer.userId === userId || (cleanEmail && branchDealer.email?.trim().toLowerCase() === cleanEmail))) {
      targetId = branchId;
    }
  }
  let dealer = memoryDealers.get(targetId) || memoryDealers.get(dealerId);
  if (!dealer) {
    return res.status(400).json({
      success: false,
      message: 'Please complete your business address before saving payout details.'
    });
  }

  dealer.bankAccountHolder = String(accountHolderName).trim();
  dealer.bankAccountNumber = String(accountNumber).trim();
  dealer.bankIfsc = String(ifscCode).trim().toUpperCase();
  dealer.panNumber = String(panNumber).trim().toUpperCase();

  const accountRef = `dealer_${dealer.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  dealer.payoutDetails = {
    accountHolderName: dealer.bankAccountHolder,
    accountNumber: dealer.bankAccountNumber,
    ifscCode: dealer.bankIfsc,
    panNumber: dealer.panNumber,
    account_id: accountRef
  };
  dealer.updatedAt = new Date().toISOString();

  memoryDealers.set(dealer.id, dealer);
  await saveStoreToDisk();

  try {
    await (prisma as any).dealer?.updateMany({
      where: { id: dealer.id },
      data: {
        bankAccountHolder: dealer.bankAccountHolder,
        bankAccountNumber: dealer.bankAccountNumber,
        bankIfsc: dealer.bankIfsc,
        panNumber: dealer.panNumber
      }
    });
  } catch (err) {
    // In-memory fallback is already updated
  }

  return res.json({
    success: true,
    message: 'Payout details saved successfully',
    account_id: accountRef,
    payoutDetails: dealer.payoutDetails,
    dealer
  });
});

/**
 * GET /api/dealer/onboarding/payout
 * Retrieve dealer payout bank details & PAN (supports query by dealerId for checkout settlement display)
 */
router.get('/onboarding/payout', authenticateDealerUser, async (req: Request, res: Response) => {
  const queryDealerId = req.query.dealerId as string;
  const userId = (req as any).userId;
  const cleanEmail = String((req as any).userEmail || '').trim().toLowerCase();
  let dealerId = queryDealerId;

  if (!dealerId) {
    if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
    dealerId = getDealerId(req);
  }

  const dealer = dealerId ? memoryDealers.get(dealerId) : undefined;
  if (!dealer) {
    return res.json({ success: true, payoutDetails: null, dealerName: 'After Brakes Partner' });
  }
  const isOwner = Boolean(
    userId && (dealer.userId === userId || (cleanEmail && dealer.email?.trim().toLowerCase() === cleanEmail))
  );

  const payout = dealer?.payoutDetails || (dealer?.bankAccountNumber ? {
    accountHolderName: dealer.bankAccountHolder || '',
    accountNumber: dealer.bankAccountNumber || '',
    ifscCode: dealer.bankIfsc || '',
    panNumber: dealer.panNumber || '',
    account_id: `dealer_${(dealer?.id || '').replace(/[^a-zA-Z0-9_-]/g, '_')}`
  } : null);

  const rawAcc = payout?.accountNumber || '';
  const maskedAcc = rawAcc.length > 4 ? `•••• ${rawAcc.slice(-4)}` : rawAcc;

  return res.json({
    success: true,
    payoutDetails: payout ? {
      accountHolderName: payout.accountHolderName,
      account_id: payout.account_id,
      maskedAccountNumber: maskedAcc,
      ...(isOwner ? {
        accountNumber: payout.accountNumber,
        ifscCode: payout.ifscCode,
        panNumber: payout.panNumber,
      } : {}),
    } : null,
    dealerName: dealer?.businessName || 'After Brakes Partner'
  });
});

/**
 * POST /api/dealer/onboarding/discard-draft
 * Discards incomplete dealer onboarding draft so it is not listed or treated as active
 */
router.post('/onboarding/discard-draft', authenticateDealerUser, async (req: Request, res: Response) => {
  const dealerId = getDealerId(req);
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const userEmail = (req as any).userEmail ? String((req as any).userEmail).trim().toLowerCase() : undefined;

  // 1. Purge only incomplete DRAFT applications from in-memory store (never PENDING_REVIEW/APPROVED)
  for (const [id, d] of Array.from(memoryDealers.entries())) {
    const matches = (id === dealerId) || (userId && d.userId === userId) || (userEmail && d.email?.trim().toLowerCase() === userEmail);
    if (matches && d.applicationStatus === 'DRAFT') {
      memoryDealers.delete(id);
      for (const [vId, v] of Array.from(memoryVehicles.entries())) {
        if (v.dealerId === id) memoryVehicles.delete(vId);
      }
    }
  }
  await saveStoreToDisk();

  // 2. Purge from PostgreSQL Prisma
  try {
    const orConds: any[] = [];
    if (dealerId) orConds.push({ id: dealerId });
    if (userId) orConds.push({ userId });
    if (userEmail) orConds.push({ email: userEmail });

    if (orConds.length > 0) {
      const existing = await (prisma as any).dealer?.findFirst({
        where: { OR: orConds }
      });
      if (existing && existing.applicationStatus !== 'APPROVED') {
        await (prisma as any).dealerIdentityDoc?.deleteMany({ where: { dealerId: existing.id } }).catch(() => {});
        await (prisma as any).vehicle?.deleteMany({ where: { dealerId: existing.id } }).catch(() => {});
        await (prisma as any).dealer?.delete({ where: { id: existing.id } }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Error discarding draft dealer in prisma:', err);
  }

  return res.json({ success: true, message: 'Draft discarded successfully' });
});

/**
 * POST /api/dealer/onboarding/submit
 * Final application submission: Transitions status to PENDING_REVIEW for admin manual review
 */
router.post('/onboarding/submit', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  if (await blockIfAlreadyPoolingHost(req, res)) return;
  const dealerId = getDealerId(req);
  const userEmail = (req as any).userEmail;
  const cleanEmail = (userEmail || '').trim().toLowerCase();

  let dealer = memoryDealers.get(dealerId);
  const isAlreadyApproved = dealer?.applicationStatus === 'APPROVED';
  const resolvedStatus = isAlreadyApproved ? 'APPROVED' : 'PENDING_REVIEW';

  if (!dealer) {
    return res.status(400).json({
      success: false,
      message: 'Please complete your business address before submitting your application.'
    });
  } else {
    dealer.applicationStatus = resolvedStatus;
    if (cleanEmail && !dealer.email) {
      dealer.email = cleanEmail;
    }
    dealer.updatedAt = new Date().toISOString();
  }
  memoryDealers.set(dealerId, dealer);
  await saveStoreToDisk();

  try {
    const orConds: any[] = [{ id: dealerId }];
    if (dealer.userId) orConds.push({ userId: dealer.userId });
    if (userId) orConds.push({ userId });
    if (cleanEmail) orConds.push({ email: cleanEmail });

    await (prisma as any).dealer?.updateMany({
      where: { OR: orConds },
      data: {
        applicationStatus: resolvedStatus,
        locationStatus: 'APPROVED',
        ...(cleanEmail ? { email: cleanEmail } : {})
      }
    });
  } catch (err) {}

  return res.json({
    success: true,
    message: isAlreadyApproved ? 'Dealer profile updated.' : 'Currently under review, will let you know once its reviewed',
    applicationStatus: resolvedStatus,
    dealer
  });
});

/**
 * GET /api/dealer/bookings
 * Bookings for this dealer's fleet
 */
router.get('/bookings', authenticateDealerUser, async (req: Request, res: Response) => {
  const dealerId = getDealerId(req);
  const { status } = req.query;
  if (!(req as any).userId) return res.status(401).json({ message: 'Sign in to view fleet bookings.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Bookings are temporarily unavailable.' });
  const dealerBookings = Array.from(memoryBookings.values()).filter(b => b.dealerId === dealerId);

  const nowMs = Date.now();
  const normalizeIsoDate = (raw: string): string => {
    const clean = String(raw || '').trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
    const sep = clean.includes('-') ? '-' : clean.includes('/') ? '/' : '';
    if (sep) {
      const parts = clean.split(sep).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        const [a, b, c] = parts;
        const [y, m, d] = a > 1000 ? [a, b, c] : [c, b, a];
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return new Date(parsed.getTime() + 330 * 60_000).toISOString().slice(0, 10);
    }
    return new Date(nowMs + 330 * 60_000).toISOString().slice(0, 10);
  };

  // The shop sees its average, not which customer gave which rating.
  const enriched = dealerBookings.map(entry => {
    const { rated: _rated, rating: _rating, ratingFeedback: _feedback, ratingSkipped: _skipped, ...b } = entry as InMemoryBooking & Record<string, unknown>;
    const rawStatus = String(b.status || '').trim().toUpperCase();
    let resolvedStatus: 'ACTIVE' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED' =
      rawStatus === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE';

    if (resolvedStatus !== 'CANCELLED' && b.startDate) {
      try {
        const startIso = normalizeIsoDate(b.startDate);
        const endIso = normalizeIsoDate(b.endDate || b.startDate);
        const startMs = rentalBoundary(startIso, b.startTime || '9:00 AM', false);
        const endMs = rentalBoundary(endIso, b.endTime || '6:00 PM', true);
        if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
          if (nowMs < startMs) {
            resolvedStatus = 'ACTIVE';
          } else if (nowMs > endMs) {
            resolvedStatus = 'COMPLETED';
          } else {
            resolvedStatus = 'IN PROGRESS';
          }
        }
      } catch {}
    }
    const vehicle = memoryVehicles.get(b.vehicleId);
    const targetDealerId = (b.dealerId || vehicle?.dealerId || '') as string;
    const dealer = targetDealerId ? memoryDealers.get(targetDealerId) : undefined;
    const compactVehicle = vehicle ? {
      ...vehicle,
      photos: Array.isArray(vehicle.photos) ? vehicle.photos.slice(0, 1) : [],
    } : undefined;
    const { dlDocUrl: _dlDoc, dlBackDocUrl: _dlBackDoc, aadhaarDocUrl: _aadhaarDoc, ...safeBooking } = b as any;
    return {
      ...safeBooking,
      status: resolvedStatus,
      vehicle: compactVehicle,
      dealerPhone: b.dealerPhone || dealer?.phone || '',
      dealerEmail: b.dealerEmail || dealer?.email || '',
      dealerName: b.dealerName || dealer?.businessName || (vehicle as any)?.dealerName || 'After Brakes',
      dealerAddress: b.dealerAddress || dealer?.fullAddress || (vehicle as any)?.dealerAddress || ''
    };
  });

  let filtered = enriched;
  if (status && status !== 'all') {
    filtered = enriched.filter(b => b.status.toLowerCase() === (status as string).toLowerCase());
  }

  return res.json({
    success: true,
    bookings: filtered
  });
});

function isCustomerBooking(booking: InMemoryBooking, userId: string, userEmail: string) {
  return booking.customerEmail
    ? booking.customerEmail.trim().toLowerCase() === userEmail.trim().toLowerCase()
    : booking.userId === userId;
}

const localWishlists = new Map<string, Map<string, object>>();

export async function clearCustomerWishlist(email: string) {
  const scope = `wishlist:${email.trim().toLowerCase()}` as const;
  if (usesMarketplaceDatabase) await deleteWishlistRecords(scope);
  localWishlists.delete(scope);
}

router.get('/customer/wishlist', authenticateDealerUser, async (req, res) => {
  const email = (req as Request & { userEmail?: string }).userEmail?.trim().toLowerCase();
  if (!email) return res.status(401).json({ message: 'Sign in to view your wishlist.' });
  const scope = `wishlist:${email}` as const;
  try {
    const records = usesMarketplaceDatabase
      ? (await readWishlistRecords(scope)).map(({ id, data }) => [id, data] as const)
      : Array.from(localWishlists.get(scope) || []);
    res.set('Cache-Control', 'private, no-store');
    return res.json({
      cars: records.filter(([id]) => id.startsWith('car:')).map(([, item]) => item),
      dealers: records.filter(([id]) => id.startsWith('dealer:')).map(([, item]) => item),
    });
  } catch {
    return res.status(503).json({ message: 'Could not load your wishlist.' });
  }
});

router.patch('/customer/wishlist', authenticateDealerUser, async (req, res) => {
  const email = (req as Request & { userEmail?: string }).userEmail?.trim().toLowerCase();
  if (!email) return res.status(401).json({ message: 'Sign in to update your wishlist.' });
  if (!Array.isArray(req.body?.changes) || req.body.changes.length > 100) {
    return res.status(400).json({ message: 'Invalid wishlist update.' });
  }
  const scope = `wishlist:${email}` as const;
  const updates = new Map<string, MarketplaceChange>();
  for (const change of req.body.changes) {
    if (!change || !['car', 'dealer'].includes(change.kind) || typeof change.id !== 'string'
      || !change.id || change.id.length > 120
      || (change.item !== null && (typeof change.item !== 'object' || change.item?.id !== change.id))) {
      return res.status(400).json({ message: 'Invalid wishlist item.' });
    }
    const id = `${change.kind}:${change.id}`;
    updates.set(id, { scope, id, data: change.item });
  }
  try {
    if (usesMarketplaceDatabase) await writeMarketplaceChanges(Array.from(updates.values()));
    else {
      const records = localWishlists.get(scope) || new Map();
      for (const { id, data } of updates.values()) {
        if (data) records.set(id, data);
        else records.delete(id);
      }
      localWishlists.set(scope, records);
    }
    return res.json({ success: true });
  } catch {
    return res.status(503).json({ message: 'Could not update your wishlist.' });
  }
});

router.get('/customer/bookings', authenticateDealerUser, (req, res) => {
  const { userId, userEmail } = req as Request & { userId?: string; userEmail?: string };
  if (!userId || !userEmail) return res.status(401).json({ message: 'Sign in to view bookings.' });
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'Bookings are temporarily unavailable.' });
  const bookings = Array.from(memoryBookings.values())
    .filter(booking => isCustomerBooking(booking, userId, userEmail))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ dlDocUrl, dlBackDocUrl, aadhaarDocUrl, dlNumber, aadhaarNumber, vehicleSnapshot, ...booking }) => {
      const vehicle = memoryVehicles.get(booking.vehicleId);
      const dealer = memoryDealers.get(booking.dealerId);
      const car = vehicle ? {
        id: vehicle.id, manufacturer: vehicle.manufacturer, model: vehicle.model, year: vehicle.year,
        fuelType: vehicle.fuelType, transmission: vehicle.transmission, seats: vehicle.seats,
        pricePerDay: vehicle.pricePerDay, discountedPrice: vehicle.discountedPrice, photos: vehicle.photos.slice(0, 1),
        rcNumber: vehicle.rcNumber, vehicleType: vehicle.vehicleType, dealerId: booking.dealerId,
        dealerName: dealer?.businessName || booking.dealerName, dealerAddress: dealer?.fullAddress || booking.dealerAddress,
        dealerPhone: dealer?.phone || booking.dealerPhone, dealerEmail: dealer?.email || booking.dealerEmail,
        dealerUpiId: dealer?.upiId || booking.dealerUpiId,
        dealerCoordinates: dealer ? { lat: dealer.latitude, lng: dealer.longitude } : undefined,
      } : vehicleSnapshot || { id: booking.vehicleId, manufacturer: 'Rental', dealerId: booking.dealerId, dealerName: booking.dealerName, photos: [] };
      return {
        ...booking,
        dealerUpiId: booking.dealerUpiId || dealer?.upiId,
        car,
        bookingDate: booking.createdAt,
        deliveryLocation: booking.deliveryAddress ? { address: booking.deliveryAddress, lat: booking.deliveryLat, lng: booking.deliveryLng } : null,
        pickupLocation: booking.pickupAddress ? { address: booking.pickupAddress, lat: booking.pickupLat, lng: booking.pickupLng } : null,
      };
    });
  res.set('Cache-Control', 'private, no-store');
  return res.json({ success: true, bookings });
});

/**
 * POST /api/dealer/bookings
 * Record a booking made by a customer for a dealer vehicle
 */
router.post('/bookings', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = req as Request & { userId?: string; userEmail?: string };
  if (!userId || !userEmail) return res.status(401).json({ message: 'Sign in to make a booking.' });
  const {
    vehicleId,
    dealerId,
    customerName,
    customerPhone,
    startDate,
    endDate,
    startTime,
    endTime,
    rentalPrice,
    hasDelivery,
    deliveryAddress,
    pickupAddress,
    deliveryLat,
    deliveryLng,
    pickupLat,
    pickupLng,
    sameAsDelivery
  } = req.body;

  const id = typeof req.body.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(req.body.id) ? req.body.id : randomUUID();
  const bookingReference = `AB-${new Date().getFullYear()}-${id.replace(/-/g, '').slice(-8).toUpperCase()}`;
  if (typeof vehicleId !== 'string' || typeof startDate !== 'string' || typeof endDate !== 'string'
      || (startTime != null && typeof startTime !== 'string') || (endTime != null && typeof endTime !== 'string')
      || !(rentalBoundary(startDate, startTime) < rentalBoundary(endDate, endTime, true))) {
    return res.status(400).json({ message: 'Select a valid rental date and time.' });
  }
  const quotedPrice = Number(rentalPrice);
  if (!Number.isFinite(quotedPrice) || quotedPrice < 0) {
    return res.status(400).json({ message: 'This rental quote is invalid. Reopen the booking to refresh it.' });
  }
  const dates = { startDate, endDate, startTime, endTime };
  const email = userEmail.trim().toLowerCase();
  const dealer = memoryDealers.get(dealerId);
  const vehicle = memoryVehicles.get(vehicleId);

  const newBooking: InMemoryBooking = {
    id,
    vehicleId,
    dealerId,
    userId,
    customerName: customerName || 'Customer',
    customerPhone: customerPhone || '',
    customerEmail: email,
    bookingReference,
    startDate: startDate || new Date().toISOString().split('T')[0],
    endDate: endDate || new Date().toISOString().split('T')[0],
    startTime,
    endTime,
    durationDays: 1, // days, hours and price are filled in from the live listing in decide()
    rentalPrice: 0,
    depositAmount: 0,
    hasDelivery: Boolean(hasDelivery),
    deliveryFee: 0,
    deliveryAddress,
    pickupAddress: pickupAddress || deliveryAddress,
    deliveryLat: deliveryLat ? Number(deliveryLat) : undefined,
    deliveryLng: deliveryLng ? Number(deliveryLng) : undefined,
    pickupLat: pickupLat ? Number(pickupLat) : undefined,
    pickupLng: pickupLng ? Number(pickupLng) : undefined,
    sameAsDelivery: Boolean(sameAsDelivery),
    estimatedTotal: 0,
    status: 'UPCOMING',
    createdAt: new Date().toISOString(),
    dlDocUrl: req.body.dlDocUrl || undefined,
    dlBackDocUrl: req.body.dlBackDocUrl || undefined,
    aadhaarDocUrl: req.body.aadhaarDocUrl || undefined,
    dlNumber: req.body.dlNumber || undefined,
    aadhaarNumber: req.body.aadhaarNumber || undefined,
    dealerPhone: dealer?.phone,
    dealerEmail: dealer?.email,
    dealerName: dealer?.businessName,
    dealerAddress: dealer?.fullAddress,
    dealerUpiId: dealer?.upiId,
    paymentMethod: 'AT_HANDOVER',
    paymentStatus: 'PENDING',
    isHourly: false,
    vehicleSnapshot: vehicle ? {
      id: vehicle.id,
      manufacturer: vehicle.manufacturer,
      model: vehicle.model,
      year: vehicle.year,
      fuelType: vehicle.fuelType,
      transmission: vehicle.transmission,
      seats: vehicle.seats,
      pricePerDay: vehicle.pricePerDay,
      discountedPrice: vehicle.discountedPrice,
      photos: vehicle.photos.slice(0, 1),
      vehicleType: vehicle.vehicleType,
      rcNumber: vehicle.rcNumber,
      plateNumber: vehicle.rcNumber,
      dealerName: dealer?.businessName,
      dealerId: vehicle.dealerId,
      dealerPhone: dealer?.phone,
      dealerEmail: dealer?.email,
      dealerUpiId: dealer?.upiId,
      dealerAddress: dealer?.fullAddress,
      dealerCoordinates: dealer ? { lat: dealer.latitude, lng: dealer.longitude } : undefined,
    } : undefined,
  };

  const decide = (bookings: InMemoryBooking[], currentVehicle: InMemoryVehicle | undefined) => {
    const existing = bookings.find(booking => booking.id === id);
    if (existing) return existing.vehicleId === vehicleId && isCustomerBooking(existing, userId, email) ? { booking: existing } : { error: 'Booking reference already exists.' };
    if (!currentVehicle || currentVehicle.dealerId !== dealerId || dealer?.applicationStatus !== 'APPROVED' || !canListVehicle(currentVehicle, dates)) {
      return { error: 'This vehicle is unavailable for the selected dates.' };
    }
    // The bill comes only from the dealer's listing and the chosen dates, never from the browser.
    const quote = quoteRental(currentVehicle, dates);
    if (Math.abs(quote.rentalPrice - quotedPrice) > 1) {
      return { error: `The price for these dates is ₹${quote.rentalPrice}. Go back and reopen the vehicle to see the latest price.` };
    }
    Object.assign(newBooking, quote, {
      depositAmount: Number(currentVehicle.depositAmount || 0),
      estimatedTotal: quote.rentalPrice,
    });
    if (hasDelivery) {
      const bike = currentVehicle.vehicleType === 'bike';
      if (currentVehicle.deliveryOption === 'self_pickup' || (bike && !currentVehicle.bikeDeliveryEnabled)) {
        return { error: 'This vehicle is available for self-pickup only.' };
      }
      if (bike && !fullDayBikeRental(dates, quote.isHourly)) {
        return { error: 'Bike delivery requires a rental of at least 24 hours.' };
      }
      const { radiusKm, fee } = deliveryTerms(currentVehicle.vehicleType);
      const inRange = (lat: unknown, lng: unknown) =>
        typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        && Number.isFinite(dealer.latitude) && Number.isFinite(dealer.longitude)
        && calculateDistanceKm(lat, lng, dealer.latitude, dealer.longitude) <= radiusKm;
      if (!inRange(deliveryLat, deliveryLng) || (sameAsDelivery !== true && !inRange(pickupLat, pickupLng))) {
        return { error: `Delivery and return pickup must both be within ${radiusKm} km of the dealership.` };
      }
      newBooking.deliveryLat = deliveryLat;
      newBooking.deliveryLng = deliveryLng;
      newBooking.pickupLat = sameAsDelivery === true ? deliveryLat : pickupLat;
      newBooking.pickupLng = sameAsDelivery === true ? deliveryLng : pickupLng;
      newBooking.deliveryFee = fee;
      newBooking.estimatedTotal = quote.rentalPrice + fee;
    }
    const closedDates = dealer?.closedDates ?? [];
    if (closedDates.some(day => day.slice(0, 10) >= startDate.slice(0, 10) && day.slice(0, 10) <= endDate.slice(0, 10))) {
      return { error: 'The dealer is closed during the selected dates.' };
    }
    if (bookings.some(booking => booking.status !== 'CANCELLED' && rentalDatesOverlap(dates, booking))) {
      return { error: 'This vehicle is already booked for the selected dates or time.' };
    }
    return { booking: newBooking };
  };

  try {
    const result = usesMarketplaceDatabase
      ? await reserveMarketplaceVehicle<InMemoryBooking>(vehicleId, id, (bookings, currentVehicle) => decide(bookings, currentVehicle as InMemoryVehicle | undefined))
      : decide(Array.from(memoryBookings.values()).filter(booking => booking.vehicleId === vehicleId || booking.id === id), vehicle);
    if (!result.booking) return res.status(409).json({ message: result.error });
    memoryBookings.set(result.booking.id, result.booking);
    version++;
    if (usesMarketplaceDatabase) {
      const record = { scope: 'booking' as const, id: result.booking.id, data: result.booking };
      persisted.set(recordKey(record), { record, json: JSON.stringify(result.booking) });
    }
    // The database already committed the booking. Write the compatibility copy outside the response path.
    if (usesMarketplaceDatabase) setImmediate(writeLocalStore);
    else writeLocalStore();
    // A repeated request returns the booking made the first time, which was already announced.
    if (result.booking === newBooking) alertRentalBooked(newBooking, shortBookingId(id), dealer);
    return res.json({ success: true, booking: result.booking });
  } catch (error) {
    console.error('[Bookings] Reservation write failed', error);
    return res.status(503).json({ message: 'Could not confirm your booking. Please try again.' });
  }
});

/**
 * DELETE /api/dealer/bookings/:id
 * Delete or cancel a booking
 */
router.delete('/bookings/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = req as Request & { userId?: string; userEmail?: string };
  if (!userId || !userEmail) return res.status(401).json({ message: 'Sign in to cancel a booking.' });
  const id = String(req.params.id);
  const booking = Array.from(memoryBookings.values()).find(item => (item.id === id || item.bookingReference === id)
    && isCustomerBooking(item, userId, userEmail));
  if (!booking) return res.status(404).json({ message: 'Booking not found.' });
  // A finished trip stays in the shop's records and earnings.
  if (rentalBoundary(booking.endDate, booking.endTime, true) <= Date.now()) {
    return res.status(409).json({ message: 'This trip has already ended, so it can no longer be cancelled.' });
  }

  const cancelled = { ...booking, status: 'CANCELLED' as const };
  memoryBookings.set(booking.id, cancelled);
  try {
    await saveStoreToDisk();
  } catch {
    memoryBookings.set(booking.id, booking);
    return res.status(503).json({ message: 'Could not cancel your booking. Please try again.' });
  }
  alertRentalCancelled(booking, memoryDealers.get(booking.dealerId));
  return res.json({ success: true });

});


/**
 * POST /api/dealer/send-invoice
 * Send invoice PDF and summary via email
 */
const MAX_INVOICES_PER_BOOKING = 5;
const MAX_INVOICES_PER_USER = 40;
const MAX_INVOICE_PDF_CHARS = 8 * 1024 * 1024;
const invoiceSends = new Map<string, number[]>();

const invoicesToday = (key: string) =>
  (invoiceSends.get(key) || []).filter(at => Date.now() - at < 24 * 60 * 60 * 1000);

/** The short number shown in the app. Same rule as formatBookingId in frontend/src/utils/dateUtils.ts. */
function shortBookingId(id: string): string {
  const digits = id.replace(/^bk-?/, '').replace(/\D/g, '');
  return 'AB' + (digits ? digits.slice(-10).padStart(10, '0') : '0989095909');
}

router.post('/send-invoice', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = String((req as any).userId || '');
  const userEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
  try {
    const { email, bookingId, invoiceNum, pdfBase64 } = req.body;
    const reference = String(bookingId || invoiceNum || '');
    // Only the customer of a booking, or the shop that rented it out, can email its invoice.
    const booking = Array.from(memoryBookings.values()).find(item =>
      (item.id === reference || item.bookingReference === reference || shortBookingId(item.id) === reference)
      && (isCustomerBooking(item, userId, userEmail) || ownsDealer(memoryDealers.get(item.dealerId), req))
    );
    if (!booking) return res.status(404).json({ success: false, error: 'Booking not found.' });

    // It goes to the person asking or to the booking's customer, never to an address of their choice.
    const requested = String(email || '').trim().toLowerCase();
    const customerEmail = String(booking.customerEmail || '').trim().toLowerCase();
    const recipient = requested && requested === userEmail ? userEmail : customerEmail || userEmail;
    if (!recipient) return res.status(400).json({ success: false, error: 'This booking has no email address.' });

    const userKey = `user:${userEmail || userId}`;
    const bookingKey = `booking:${booking.id}`;
    if (invoicesToday(bookingKey).length >= MAX_INVOICES_PER_BOOKING || invoicesToday(userKey).length >= MAX_INVOICES_PER_USER) {
      return res.status(429).json({ success: false, error: 'This invoice was already sent several times today. Please check your inbox and spam folder.' });
    }
    if (invoiceSends.size > 5000) {
      for (const key of invoiceSends.keys()) if (!invoicesToday(key).length) invoiceSends.delete(key);
    }
    invoiceSends.set(bookingKey, [...invoicesToday(bookingKey), Date.now()]);
    invoiceSends.set(userKey, [...invoicesToday(userKey), Date.now()]);

    // Everything in the email comes from the saved booking, not from the browser.
    const vehicle = memoryVehicles.get(booking.vehicleId) || (booking as any).vehicleSnapshot;
    const pdf = typeof pdfBase64 === 'string' && pdfBase64.length <= MAX_INVOICE_PDF_CHARS
      ? pdfBase64.replace(/^data:[^,]*,/, '')
      : '';
    const result = await sendInvoiceEmail({
      toEmail: recipient,
      customerName: booking.customerName || 'Valued Customer',
      vehicleName: vehicle?.manufacturer && vehicle?.model ? `${vehicle.manufacturer} ${vehicle.model}` : 'Rental Vehicle',
      invoiceNum: invoiceNum === booking.bookingReference ? booking.bookingReference : shortBookingId(booking.id),
      totalAmount: Number(booking.estimatedTotal) || 0,
      payAtHandover: booking.paymentStatus === 'PENDING', // the same rule as the PDF
      depositAmount: booking.depositAmount ? Number(booking.depositAmount) : undefined,
      startDate: booking.startDate,
      endDate: booking.endDate,
      startTime: booking.startTime,
      endTime: booking.endTime,
      pdfBase64: pdf.startsWith('JVBERi') ? pdf : undefined, // base64 of "%PDF-"
    });

    return res.json({
      success: true,
      message: `Invoice sent successfully to ${recipient}`,
      result
    });
  } catch (err: any) {
    console.error('[Dealer Route] Error sending invoice:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to dispatch invoice email'
    });
  }
});



/**
 * POST /api/dealer/admin/verify
 * Integration point for administrative verification of dealer or vehicle
 */
router.post('/admin/verify', authenticateDealerUser, async (req: Request, res: Response) => {
  const callerEmail = String((req as any).userEmail || '').trim().toLowerCase();
  if (!(req as any).userId || callerEmail !== 'afterbrakes@gmail.com') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  await refreshMarketplace(true);
  const { targetType, targetId, decision, rejectionReason } = req.body;

  if (targetType === 'dealer') {
    const dealer = memoryDealers.get(targetId);
    if (!dealer) return res.status(404).json({ success: false, message: 'Dealer not found' });
    dealer.applicationStatus = decision;
    dealer.identityStatus = decision === 'APPROVED' ? 'APPROVED' : 'ACTION_REQUIRED';
    if (rejectionReason) dealer.rejectionReason = rejectionReason;
    memoryDealers.set(targetId, dealer);
    const approvedVehicleNames: string[] = [];
    if (decision === 'APPROVED') {
      for (const v of memoryVehicles.values()) {
        if (v.dealerId === targetId && v.listingStatus === 'PENDING_REVIEW') {
          v.listingStatus = 'APPROVED';
          v.updatedAt = new Date().toISOString();
          memoryVehicles.set(v.id, v);
          const name = `${v.manufacturer || ''} ${v.model || ''}`.trim();
          if (name) approvedVehicleNames.push(name);
        }
      }
      if (dealer.email) {
        void sendVehicleLiveEmail({
          toEmail: dealer.email,
          dealerName: dealer.ownerName || dealer.businessName || 'Partner',
          vehicleName: approvedVehicleNames.length > 0 ? approvedVehicleNames.join(', ') : undefined,
          shopName: dealer.businessName
        }).catch(() => {});
      }
    }
    await saveStoreToDisk();
    return res.json({ success: true, dealer });
  } else if (targetType === 'vehicle') {
    const vehicle = memoryVehicles.get(targetId);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    vehicle.listingStatus = decision;
    memoryVehicles.set(targetId, vehicle);
    await saveStoreToDisk();
    if (decision === 'APPROVED') {
      const dealer = memoryDealers.get(vehicle.dealerId);
      if (dealer?.email) {
        const vehicleName = `${vehicle.manufacturer || ''} ${vehicle.model || ''}`.trim() || 'Vehicle';
        void sendVehicleLiveEmail({
          toEmail: dealer.email,
          dealerName: dealer.ownerName || dealer.businessName || 'Partner',
          vehicleName,
          shopName: dealer.businessName
        }).catch(() => {});
      }
    }
    return res.json({ success: true, vehicle });
  }

  return res.status(400).json({ success: false, message: 'Invalid targetType' });
});

/**
 * POST /api/dealer/rate & POST /api/dealer/:id/rate
 * Allows customer to rate a dealer (1-5 stars) after a drive
 */
const handleRateDealer = async (req: Request, res: Response) => {
  if (!(req as any).userId) return res.status(401).json({ success: false, message: 'Sign in required to rate.' });
  await refreshMarketplace(true);
  const { rating, bookingId, feedback } = req.body || {};
  const skipped = req.body?.skipped === true;
  const numRating = Number(rating);

  if (!skipped && (!Number.isInteger(numRating) || numRating < 1 || numRating > 5)) {
    return res.status(400).json({
      success: false,
      message: 'Rating must be a number between 1 and 5 stars'
    });
  }

  // Only the customer of a finished trip can rate it, and only once.
  const booking = memoryBookings.get(String(bookingId || ''));
  if (!booking || booking.status === 'CANCELLED' || !isCustomerBooking(booking, (req as any).userId, String((req as any).userEmail || ''))) {
    return res.status(403).json({ success: false, message: 'You can rate a dealer only after booking with them.' });
  }
  if ((booking as any).rated) {
    return res.status(409).json({ success: false, code: 'ALREADY_RATED', rating: (booking as any).rating, message: 'You have already rated this trip.' });
  }
  if (!(rentalBoundary(booking.endDate, booking.endTime, true) <= Date.now())) {
    return res.status(409).json({ success: false, code: 'NOT_ENDED', message: 'You can rate this trip once it ends.' });
  }
  if (skipped) {
    // The customer says this trip never happened, so the shop gets no stars for it.
    memoryBookings.set(booking.id, { ...booking, ratingSkipped: true } as InMemoryBooking);
    await saveStoreToDisk();
    return res.json({ success: true, skipped: true });
  }
  const dealer = memoryDealers.get(booking.dealerId);
  if (!dealer) {
    return res.status(404).json({ success: false, message: 'Dealer not found' });
  }
  if (ownsDealer(dealer, req)) {
    return res.status(403).json({ success: false, message: 'You cannot rate your own shop.' });
  }

  const curRating = typeof dealer.rating === 'number' ? dealer.rating : 0;
  const curCount = typeof dealer.ratingCount === 'number' ? dealer.ratingCount : 0;
  const newCount = curCount + 1;
  const newSum = (typeof dealer.ratingSum === 'number' ? dealer.ratingSum : curRating * curCount) + numRating;

  dealer.rating = Math.round((newSum / newCount) * 10) / 10;
  dealer.ratingSum = newSum;
  dealer.ratingCount = newCount;
  dealer.updatedAt = new Date().toISOString();
  memoryDealers.set(dealer.id, dealer);

  memoryBookings.set(booking.id, {
    ...booking,
    rated: true,
    rating: numRating,
    ratingSkipped: undefined,
    ...(feedback ? { ratingFeedback: String(feedback).slice(0, 1000) } : {}),
  } as InMemoryBooking);

  await saveStoreToDisk();

  return res.json({
    success: true,
    message: 'Rating submitted successfully',
    dealerId: dealer.id,
    businessName: dealer.businessName,
    rating: dealer.rating,
    ratingCount: dealer.ratingCount
  });
};

router.post('/rate', authenticateDealerUser, handleRateDealer);
router.post('/:id/rate', authenticateDealerUser, handleRateDealer);

function toCustomerVehicle(v: InMemoryVehicle, dealer: InMemoryDealer, dates: RentalDates) {
  return {
    id: v.id,
    vehicleType: v.vehicleType || 'car',
    cc: v.cc || '',
    manufacturer: v.manufacturer,
    model: v.model,
    variant: v.variant || '',
    year: v.year,
    fuelType: v.fuelType,
    transmission: v.transmission,
    seats: v.seats,
    airConditioning: v.airConditioning || (v.hasAc !== false ? 'Yes' : 'No'),
    hasAc: v.hasAc !== undefined ? Boolean(v.hasAc) : v.airConditioning !== 'No',
    pricePerDay: v.pricePerDay,
    discountedPrice: Number(v.discountedPrice) > 0 ? Number(v.discountedPrice) : undefined,
    rcNumber: v.rcNumber || '',
    plateNumber: v.rcNumber || '',
    availabilityStatus: v.availabilityStatus || 'AVAILABLE',
    unavailableDates: v.unavailableDates ?? null,
    bikeDeliveryEnabled: v.bikeDeliveryEnabled === true,
    deliveryOption: v.vehicleType === 'bike' && !v.bikeDeliveryEnabled ? 'self_pickup' : v.deliveryOption || 'delivery_and_pickup',
    isSanitized: v.isSanitized ?? true,
    sanitizationPolicy: v.sanitizationPolicy || 'Cleaned & Safety Checked',
    dealerName: dealer.businessName,
    dealerId: dealer.id,
    dealerUpiId: dealer.upiId,
    dealerCoordinates: { lat: dealer.latitude, lng: dealer.longitude },
    dealerAddress: dealer.fullAddress || (dealer.locality ? `${dealer.locality}, ${dealer.city}` : dealer.city) || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
    dealerTimingFrom: dealer.timingFrom || '9:00 AM',
    dealerTimingTo: dealer.timingTo || '9:00 PM',
    dealerShopTimings: dealer.shopTimings || `${dealer.timingFrom || '9:00 AM'} - ${dealer.timingTo || '9:00 PM'}`,
    dealerClosedDates: dealer.closedDates || [],
    ...vehicleAvailability(v.id, dates),
    depositAmount: v.depositAmount ? Number(v.depositAmount) : 0,
    hourlyRates: v.hourlyRates || undefined,
    photos: v.photos && v.photos.length > 0 ? v.photos : [
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800'
    ]
  };
}

function toCustomerDealership(
  dealer: InMemoryDealer,
  cars: ReturnType<typeof toCustomerVehicle>[],
  distanceKm?: number,
) {
  return {
    id: dealer.id,
    name: dealer.businessName,
    locality: dealer.locality, city: dealer.city, state: dealer.state, pincode: dealer.pincode, addressConfirmed: dealer.addressConfirmed,
    location: dealer.locality ? `${dealer.locality}, ${dealer.city}` : (dealer.city || dealer.fullAddress || 'Chennai'),
    address: dealer.fullAddress || (dealer.locality ? `${dealer.locality}, ${dealer.city}` : dealer.city) || dealer.street,
    fullAddress: dealer.fullAddress || (dealer.locality ? `${dealer.locality}, ${dealer.city}` : dealer.city) || dealer.street,
    coordinates: { lat: dealer.latitude, lng: dealer.longitude },
    rating: typeof dealer.rating === 'number' ? dealer.rating : 0,
    ratingCount: typeof dealer.ratingCount === 'number' ? dealer.ratingCount : 0,
    image: dealer.shopPhoto || cars[0]?.photos?.[0] || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800',
    startingPrice: cars.length ? Math.min(...cars.map(car =>
      car.discountedPrice && car.discountedPrice < car.pricePerDay ? car.discountedPrice : car.pricePerDay
    )) : 0,
    cars,
    distanceKm,
    timingFrom: dealer.timingFrom || '9:00 AM',
    timingTo: dealer.timingTo || '9:00 PM',
    shopTimings: dealer.shopTimings || `${dealer.timingFrom || '9:00 AM'} - ${dealer.timingTo || '9:00 PM'}`,
    closedDates: dealer.closedDates || []
  };
}

/**
 * GET /api/dealer/search & GET /api/dealers/search
 * Dynamic customer exploration endpoint querying all real registered dealers and approved cars
 */
router.get('/search', async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  await refreshMarketplace(req.query.refresh === '1');
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'The catalog is temporarily unavailable.' });
  const {
    location = '',
    startDate = '',
    endDate = '',
    startTime,
    endTime,
    vehicleType,
    userLat,
    userLng,
    lat,
    lng,
    manufacturer,
    model,
    transmission,
    seats,
    maxPrice,
    deliveryType,
    maxDistance
  } = req.query;

  const targetLat = Number(userLat || lat);
  const targetLng = Number(userLng || lng);
  const hasUserCoords = !isNaN(targetLat) && !isNaN(targetLng) && targetLat !== 0;

  const results: any[] = [];

  for (const dealer of memoryDealers.values()) {
    if (dealer.applicationStatus !== 'APPROVED') continue;
    // If dealer has marked shop closure on any date within requested search dates, do not show!
    if (startDate && endDate && Array.isArray(dealer.closedDates) && dealer.closedDates.length > 0) {
      const sStart = String(startDate).slice(0, 10);
      const sEnd = String(endDate).slice(0, 10);
      const isShopClosed = dealer.closedDates.some(cd => {
        const d = String(cd).slice(0, 10);
        return d >= sStart && d <= sEnd;
      });
      if (isShopClosed) {
        continue;
      }
    }

    // Only approved dealers or dealers with vehicles
    const allCars = Array.from(memoryVehicles.values()).filter(v => v.dealerId === dealer.id);

    const dates = {
      startDate: String(startDate),
      endDate: String(endDate),
      startTime: typeof startTime === 'string' ? startTime : undefined,
      endTime: typeof endTime === 'string' ? endTime : undefined,
    };
    const approvedCars = allCars.filter(vehicle => canListVehicle(vehicle, dates));
    if (approvedCars.length === 0) continue;
    const mappedCars = approvedCars.map(vehicle => toCustomerVehicle(vehicle, dealer, dates));

    // Keep all approved cars visible, with accurate isBooked and availability dates
    let filteredCars = mappedCars;

    // Filter by vehicle type (cars vs bikes)
    if (vehicleType === 'bikes') {
      filteredCars = filteredCars.filter(c => c.vehicleType === 'bike');
    } else if (vehicleType === 'cars') {
      filteredCars = filteredCars.filter(c => c.vehicleType !== 'bike');
    }

    // Apply customer filters
    if (manufacturer && typeof manufacturer === 'string' && manufacturer.trim()) {
      filteredCars = filteredCars.filter(c => c.manufacturer.toLowerCase() === manufacturer.toLowerCase());
    }
    if (model && typeof model === 'string' && model.trim()) {
      filteredCars = filteredCars.filter(c => c.model.toLowerCase() === model.toLowerCase());
    }
    if (transmission && typeof transmission === 'string' && transmission !== 'Any' && transmission.trim() !== '') {
      const transLower = transmission.toLowerCase().trim();
      const scootyKeywords = ['activa', 'jupiter', 'vespa', 'access', 'ntorq', 'dio', 'burgman', 'fascino', 'chetak', 'ola', 'ather', 'scooty', 'scooter'];
      if (transLower === 'scooty') {
        filteredCars = filteredCars.filter(c => {
          const t = (c.transmission || '').toLowerCase();
          const m = (c.model || '').toLowerCase();
          return t === 'automatic' || t === 'scooty' || scootyKeywords.some(k => m.includes(k));
        });
      } else if (transLower === 'bike') {
        filteredCars = filteredCars.filter(c => {
          const t = (c.transmission || '').toLowerCase();
          const m = (c.model || '').toLowerCase();
          const isScoot = t === 'automatic' || t === 'scooty' || scootyKeywords.some(k => m.includes(k));
          return !isScoot;
        });
      } else {
        filteredCars = filteredCars.filter(c => (c.transmission || '').toLowerCase() === transLower);
      }
    }
    if (seats) {
      if (seats === '4/5') filteredCars = filteredCars.filter(c => c.seats <= 5);
      else if (seats === '6/7') filteredCars = filteredCars.filter(c => c.seats >= 6);
      else if (!isNaN(Number(seats))) filteredCars = filteredCars.filter(c => c.seats === Number(seats));
    }
    if (maxPrice && !isNaN(Number(maxPrice))) {
      filteredCars = filteredCars.filter(c => {
        const effectivePrice = (c as any).discountedPrice && (c as any).discountedPrice > 0 && (c as any).discountedPrice < c.pricePerDay
          ? (c as any).discountedPrice
          : c.pricePerDay;
        return effectivePrice <= Number(maxPrice);
      });
    }

    if (filteredCars.length === 0) continue;

    // Calculate distance
    let distanceKm: number | undefined;
    if (hasUserCoords && dealer.latitude && dealer.longitude) {
      distanceKm = calculateHaversineKm(targetLat, targetLng, dealer.latitude, dealer.longitude);
    }

    if (deliveryType === 'delivery') {
      const distance = hasUserCoords ? calculateDistanceKm(targetLat, targetLng, dealer.latitude, dealer.longitude) : undefined;
      filteredCars = filteredCars.filter(car => car.deliveryOption !== 'self_pickup'
        && (distance === undefined || distance <= deliveryTerms(car.vehicleType).radiusKm)
        && (car.vehicleType !== 'bike' || !dates.startDate || !dates.endDate || !dates.startTime || !dates.endTime || fullDayBikeRental(dates, false)));
      if (!filteredCars.length) continue;
    } else if (deliveryType === 'self') {
      filteredCars = filteredCars.filter(car => String(car.deliveryOption || '') !== 'delivery_only');
      if (!filteredCars.length) continue;
    }
    if (maxDistance && !isNaN(Number(maxDistance)) && distanceKm !== undefined && distanceKm > Number(maxDistance)) {
      continue;
    }

    results.push(toCustomerDealership(dealer, filteredCars, distanceKm));
  }

  // Sort near to far
  results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

  return res.json(results);
});

/**
 * GET /api/dealer/filter-options & GET /api/dealers/filter-options & /public/filter-options
 * Dynamic filter options based strictly on currently listed vehicles from dealers
 */
router.get(['/filter-options', '/public/filter-options'], async (req: Request, res: Response) => {
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Catalog unavailable.' });
  const { vehicleType = 'cars' } = req.query;

  const manufacturersSet = new Set<string>();
  const modelsMap: Record<string, Set<string>> = {};
  const transmissionsSet = new Set<string>();
  const fuelTypesSet = new Set<string>();
  let minPrice = Infinity;
  let maxPrice = 0;
  let count = 0;

  for (const v of memoryVehicles.values()) {
    if (v.listingStatus === 'REJECTED' || v.listingStatus === 'DRAFT') continue;
    const ownerDealer = memoryDealers.get(v.dealerId);
    if (!ownerDealer || ownerDealer.applicationStatus !== 'APPROVED') continue;
    if (!canListVehicle(v)) continue;

    const isBike = v.vehicleType === 'bike';
    if (vehicleType === 'bikes' && !isBike) continue;
    if (vehicleType === 'cars' && isBike) continue;

    const manu = (v.manufacturer || '').trim();
    const mod = (v.model || '').trim();

    if (manu) {
      manufacturersSet.add(manu);
      if (!modelsMap[manu]) {
        modelsMap[manu] = new Set<string>();
      }
      if (mod) {
        modelsMap[manu].add(mod);
      }
    }

    if (v.transmission) {
      transmissionsSet.add(v.transmission.trim());
    }
    if (v.fuelType) {
      fuelTypesSet.add(v.fuelType.trim());
    }
    const effectivePrice = (v.discountedPrice && v.discountedPrice > 0 && v.discountedPrice < v.pricePerDay)
      ? v.discountedPrice
      : v.pricePerDay;
    if (typeof effectivePrice === 'number' && effectivePrice > 0) {
      if (effectivePrice < minPrice) minPrice = effectivePrice;
      if (effectivePrice > maxPrice) maxPrice = effectivePrice;
    }
    count++;
  }

  const manufacturers = Array.from(manufacturersSet).sort();
  const models: Record<string, string[]> = {};
  for (const [m, mSet] of Object.entries(modelsMap)) {
    models[m] = Array.from(mSet).sort();
  }

  return res.json({
    success: true,
    vehicleType,
    totalVehicles: count,
    manufacturers,
    models,
    transmissions: Array.from(transmissionsSet),
    fuelTypes: Array.from(fuelTypesSet),
    minPrice: minPrice === Infinity ? (vehicleType === 'bikes' ? 300 : 1000) : minPrice,
    maxPrice: maxPrice === 0 ? (vehicleType === 'bikes' ? 5000 : 20000) : maxPrice
  });
});

/**
 * POST /api/dealer/sync
 * Two-way sync of dealer profile & fleet between client and server
 */
router.post('/sync', authenticateDealerUser, async (req: Request, res: Response) => {
  const userId = (req as any).userId;
  if (!userId) return res.status(401).json({ success: false, message: 'Sign in required.' });
  if (!marketplaceAvailable()) return res.status(503).json({ success: false, message: 'Store unavailable.' });
  const { profile, vehicles, branches } = req.body;
  const dealerId = getDealerId(req);
  const cleanEmail = ((req as any).userEmail || profile?.email || '').trim().toLowerCase();

  if (profile) {
    const existing = memoryDealers.get(dealerId);
    memoryDealers.set(dealerId, {
      ...existing, // keep the owner, UPI, bank and ID details that this form does not send
      id: dealerId,
      userId: (req as any).userId || existing?.userId || 'current-user',
      email: cleanEmail || existing?.email,
      businessName: profile.businessName || existing?.businessName || 'After Brakes Partner',
      country: profile.country || existing?.country || 'India',
      timingFrom: profile.timingFrom || existing?.timingFrom,
      timingTo: profile.timingTo || existing?.timingTo,
      shopTimings: profile.shopTimings || existing?.shopTimings,
      closedDates: Array.isArray(profile.closedDates) ? profile.closedDates : (existing?.closedDates || []),
      locality: profile.locality || existing?.locality,
      street: profile.street || existing?.street,
      city: profile.city || existing?.city || '',
      state: profile.state || existing?.state,
      pincode: profile.pincode || existing?.pincode,
      addressConfirmed: existing?.addressConfirmed ?? (profile.addressConfirmed === true),
      latitude: Number(profile.latitude) || existing?.latitude || 12.8534106,
      longitude: Number(profile.longitude) || existing?.longitude || 80.0680474,
      fullAddress: profile.fullAddress || existing?.fullAddress || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
      shopPhoto: profile.shopPhoto || existing?.shopPhoto,
      rating: existing?.rating ?? 0,
      ratingCount: existing?.ratingCount ?? 0,
      applicationStatus: existing?.applicationStatus || (profile.applicationStatus === 'APPROVED' ? 'PENDING_REVIEW' : (profile.applicationStatus || 'PENDING_REVIEW')),
      identityStatus: existing?.identityStatus || 'PROCESSING',
      locationStatus: 'APPROVED',
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  if (Array.isArray(branches)) {
    for (const b of branches) {
      if (b && b.id && b.applicationStatus !== 'DRAFT') {
        const existingB = memoryDealers.get(b.id);
        if (existingB && !ownsDealer(existingB, req)) continue;
        memoryDealers.set(b.id, {
          ...existingB,
          ...b,
          email: cleanEmail || b.email || existingB?.email,
          rating: existingB?.rating ?? 0,
          ratingCount: existingB?.ratingCount ?? 0,
          ratingSum: existingB?.ratingSum,
          userId: (req as any).userId || b.userId || 'current-user',
          applicationStatus: existingB?.applicationStatus || (b.applicationStatus === 'APPROVED' ? 'PENDING_REVIEW' : (b.applicationStatus || 'PENDING_REVIEW')),
          identityStatus: existingB?.identityStatus || 'PROCESSING',
          locationStatus: 'APPROVED',
          updatedAt: new Date().toISOString()
        });
      }
    }
  }

  if (Array.isArray(vehicles)) {
    for (const v of vehicles) {
      if (v && v.id && !DEMO_VEHICLE_IDS.has(v.id)) {
        const existingVehicle = memoryVehicles.get(v.id);
        if (existingVehicle && !ownsDealer(memoryDealers.get(existingVehicle.dealerId), req)) continue;
        memoryVehicles.set(v.id, {
          ...v,
          dealerId: existingVehicle?.dealerId
            || (ownsDealer(memoryDealers.get(v.dealerId), req) ? v.dealerId : dealerId),
          bikeDeliveryEnabled: existingVehicle?.bikeDeliveryEnabled ?? (v.bikeDeliveryEnabled === true),
          deliveryOption: existingVehicle?.deliveryOption ?? v.deliveryOption,
          listingStatus: existingVehicle?.listingStatus || (v.listingStatus === 'APPROVED' ? 'PENDING_REVIEW' : (v.listingStatus || 'PENDING_REVIEW')),
          availabilityStatus: memoryVehicles.get(v.id)?.availabilityStatus ?? v.availabilityStatus ?? 'AVAILABLE',
          unavailableDates: memoryVehicles.has(v.id) ? memoryVehicles.get(v.id)?.unavailableDates
            : isRestricted(v.availabilityStatus) && validUnavailableDates(v.unavailableDates)
              ? { startDate: v.unavailableDates.startDate, endDate: v.unavailableDates.endDate } : null,
          pricePerDay: Number(v.pricePerDay) || 2500,
          discountedPrice: v.discountedPrice !== undefined && Number(v.discountedPrice) > 0 ? Number(v.discountedPrice) : undefined,
          depositAmount: v.depositAmount !== undefined ? Number(v.depositAmount) : 0,
          hourlyRates: v.hourlyRates || undefined,
          updatedAt: new Date().toISOString()
        });
      }
    }
  }

  await saveStoreToDisk();

  return res.json({
    success: true,
    message: 'Synced successfully',
    dealer: memoryDealers.get(dealerId),
    vehicles: Array.from(memoryVehicles.values()).filter(v => v.dealerId === dealerId)
  });
});

function buildPublicDealerPayload(
  dealer: any,
  dates: { startDate: string; endDate: string; startTime?: string; endTime?: string },
  vehicleType?: string
) {
  if (!dealer || dealer.applicationStatus !== 'APPROVED') return null;

  if (dates.startDate && dates.endDate && Array.isArray(dealer.closedDates) && dealer.closedDates.length > 0) {
    const sStart = String(dates.startDate).slice(0, 10);
    const sEnd = String(dates.endDate).slice(0, 10);
    const isShopClosed = dealer.closedDates.some((cd: string) => {
      const d = String(cd).slice(0, 10);
      return d >= sStart && d <= sEnd;
    });
    if (isShopClosed) return null;
  }

  const allCars = Array.from(memoryVehicles.values()).filter(v => v.dealerId === dealer.id);
  const approvedCars = allCars
    .filter(vehicle => canListVehicle(vehicle, dates))
    .map(v => ({
      id: v.id,
      vehicleType: v.vehicleType || 'car',
      cc: v.cc || '',
      manufacturer: v.manufacturer,
      model: v.model,
      variant: v.variant || '',
      fuelType: v.fuelType,
      transmission: v.transmission,
      year: v.year,
      seats: v.seats,
      pricePerDay: v.pricePerDay,
      discountedPrice: (v as any).discountedPrice !== undefined && Number((v as any).discountedPrice) > 0 ? Number((v as any).discountedPrice) : undefined,
      rcNumber: v.rcNumber || '',
      plateNumber: v.rcNumber || '',
      availabilityStatus: v.availabilityStatus || 'AVAILABLE',
      unavailableDates: v.unavailableDates ?? null,
      bikeDeliveryEnabled: v.bikeDeliveryEnabled === true,
      deliveryOption: v.vehicleType === 'bike' && !v.bikeDeliveryEnabled ? 'self_pickup' : v.deliveryOption || 'delivery_and_pickup',
      isSanitized: v.isSanitized ?? true,
      sanitizationPolicy: v.sanitizationPolicy || 'Cleaned & Safety Checked',
      dealerName: dealer.businessName,
      dealerId: dealer.id,
      dealerCoordinates: { lat: dealer.latitude, lng: dealer.longitude },
      dealerAddress: dealer.fullAddress || (dealer.locality ? `${dealer.locality}, ${dealer.city}` : dealer.city) || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202',
      dealerTimingFrom: dealer.timingFrom || '9:00 AM',
      dealerTimingTo: dealer.timingTo || '9:00 PM',
      dealerShopTimings: dealer.shopTimings || `${dealer.timingFrom || '9:00 AM'} - ${dealer.timingTo || '9:00 PM'}`,
      dealerClosedDates: dealer.closedDates || [],
      dealerPhone: dealer.phone || '',
      dealerEmail: dealer.email || '',
      ...vehicleAvailability(v.id, dates),
      depositAmount: v.depositAmount ? Number(v.depositAmount) : 0,
      hourlyRates: v.hourlyRates || undefined,
      photos: v.photos && v.photos.length > 0 ? v.photos : [
        'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800'
      ]
    }));

  let availableCars = approvedCars;
  if (vehicleType === 'bikes') {
    availableCars = availableCars.filter(c => c.vehicleType === 'bike');
  } else if (vehicleType === 'cars') {
    availableCars = availableCars.filter(c => c.vehicleType !== 'bike');
  }

  return {
    id: dealer.id,
    name: dealer.businessName,
    locality: dealer.locality,
    city: dealer.city,
    state: dealer.state,
    pincode: dealer.pincode,
    addressConfirmed: dealer.addressConfirmed,
    location: `${dealer.locality || dealer.street || 'Nandhivaram'}, ${dealer.city || 'Chennai'}`,
    address: dealer.fullAddress || `${dealer.street || dealer.locality || 'Nandhivaram'}, ${dealer.city || 'Chennai'}`,
    fullAddress: dealer.fullAddress || `${dealer.street || dealer.locality || 'Nandhivaram'}, ${dealer.city || 'Chennai'}`,
    coordinates: { lat: dealer.latitude, lng: dealer.longitude },
    rating: typeof dealer.rating === 'number' ? dealer.rating : 0,
    ratingCount: typeof dealer.ratingCount === 'number' ? dealer.ratingCount : 0,
    image: dealer.shopPhoto || availableCars[0]?.photos?.[0] || 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=800',
    startingPrice: availableCars.length > 0
      ? Math.min(...availableCars.map(c => (c as any).discountedPrice && (c as any).discountedPrice > 0 && (c as any).discountedPrice < c.pricePerDay ? (c as any).discountedPrice : c.pricePerDay))
      : 0,
    cars: availableCars,
    timingFrom: dealer.timingFrom || '9:00 AM',
    timingTo: dealer.timingTo || '9:00 PM',
    shopTimings: dealer.shopTimings || `${dealer.timingFrom || '9:00 AM'} - ${dealer.timingTo || '9:00 PM'}`,
    closedDates: dealer.closedDates || []
  };
}

/**
 * GET /api/dealer/public/approved-dealers
 * Returns list of approved dealers & approved vehicles for Explore page integration
 */
router.get('/public/approved-dealers', async (req: Request, res: Response) => {
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'The catalog is temporarily unavailable.' });
  const { startDate = '', endDate = '', startTime, endTime, vehicleType } = req.query;
  const dates = {
    startDate: String(startDate),
    endDate: String(endDate),
    startTime: typeof startTime === 'string' ? startTime : undefined,
    endTime: typeof endTime === 'string' ? endTime : undefined,
  };
  const approvedDealers: any[] = [];

  for (const dealer of memoryDealers.values()) {
    const payload = buildPublicDealerPayload(
      dealer,
      dates,
      typeof vehicleType === 'string' ? vehicleType : undefined
    );
    if (payload && payload.cars.length > 0) {
      approvedDealers.push(payload);
    }
  }

  return res.json({
    success: true,
    dealers: approvedDealers
  });
});

/**
 * GET /api/dealer/public/:dealerId
 * Returns a single approved dealer and its currently available vehicles for direct share links
 */
router.get('/public/:dealerId', async (req: Request, res: Response) => {
  if (!marketplaceAvailable()) return res.status(503).json({ message: 'The catalog is temporarily unavailable.' });
  const dealerId = String(req.params.dealerId || '');
  const dealer = memoryDealers.get(dealerId);
  if (!dealer || dealer.applicationStatus !== 'APPROVED') {
    return res.status(404).json({ success: false, message: 'Dealer shop not found.' });
  }
  const { startDate = '', endDate = '', startTime, endTime } = req.query;
  const dates = {
    startDate: String(startDate),
    endDate: String(endDate),
    startTime: typeof startTime === 'string' ? startTime : undefined,
    endTime: typeof endTime === 'string' ? endTime : undefined,
  };
  const payload = buildPublicDealerPayload(dealer, dates);
  if (!payload) {
    return res.status(404).json({ success: false, message: 'Dealer shop unavailable for selected dates.' });
  }
  return res.json({ success: true, dealer: payload });
});

export default router;
