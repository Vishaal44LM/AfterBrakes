import { atMost } from '../utils/atMost';
import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'node:crypto';
import { authenticateDealerUser, calculateHaversineKm, findDealerForUser, memoryDealers } from './dealer.routes';
import { prisma } from '../utils/prisma';
import { getUserProfileForUser, memoryUsers, saveUserToStore } from '../controllers/auth.controller';
import { registerPoolingProfileChecker } from '../utils/hostRoleGuard';
import { formatTripTime, sendChatMessageEmail, sendChatReportEmail, sendHostBookingEmail, sendRideAlertEmail } from '../utils/email';
import { getPushPublicKey, pushToUser, removePushSubscription, removePushSubscriptionsFor, savePushSubscription } from '../utils/push';
import { fuelSharePerSeat, parseCoordinate, resolveMileage, roadDistanceKm } from '../utils/poolingFare';
import {
  ensureLiveFuelPricesFresh,
  getLiveCityFuelPrice,
  getLiveFuelSnapshot,
  getLiveStateFuelPrice,
} from '../utils/liveFuelPrices';
import {
  cancelPoolingBookingRecord,
  deleteSingleMarketplaceRecord,
  readPoolingRecords,
  readPoolingRidesOnly,
  reservePoolingRideSeats,
  seedMarketplaceRecords,
  upsertSingleMarketplaceRecord,
  usesMarketplaceDatabase,
  writeMarketplaceChanges,
  type MarketplaceChange,
  type MarketplaceRecord,
} from '../utils/marketplaceRecords';

const router = Router();

export interface PoolingProfile {
  id: string;
  userId: string;
  email?: string;
  name?: string;
  phone: string;
  universityEmail?: string;
  collegeName: string;
  collegeIdFrontUrl: string;
  collegeIdBackUrl: string;
  dlUrl: string;
  dlBackUrl?: string;
  upiId: string;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PoolingRide {
  id: string;
  hostUserId: string;
  hostEmail?: string;
  hostName: string;
  hostPhone: string;
  collegeName: string;
  vehicleType: 'car' | 'bike' | 'scooty';
  vehicleManufacturer?: string;
  vehicleModel?: string;
  mileageKmpl?: number;
  fuelPricePerLitre?: number;
  rcNumber?: string;
  from: string;
  to: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  date: string;
  time: string;
  totalSeats: number;
  availableSeats: number;
  pricePerSeat: number;
  status: 'ACTIVE' | 'CANCELLED';
  createdAt: string;
  updatedAt: string;
}

export interface PoolingBooking {
  id: string;
  bookingReference: string;
  rideId: string;
  hostUserId: string;
  hostName: string;
  hostPhone?: string;
  hostUpiId?: string;
  passengerUserId: string;
  passengerName: string;
  passengerEmail?: string;
  passengerUniversityEmail?: string;
  passengerCollegeName?: string;
  passengerCollegeIdFrontUrl?: string;
  passengerCollegeIdBackUrl?: string;
  passengerPhone?: string;
  seatsBooked: number;
  pricePerSeat: number;
  totalAmount: number;
  distanceKm?: number;
  from: string;
  to: string;
  date: string;
  time: string;
  collegeName: string;
  vehicleType: 'car' | 'bike' | 'scooty';
  vehicleManufacturer?: string;
  vehicleModel?: string;
  mileageKmpl?: number;
  fuelPricePerLitre?: number;
  rcNumber?: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  pickupLocation?: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLocation?: string;
  dropLat?: number;
  dropLng?: number;
  status: 'CONFIRMED' | 'CANCELLED';
  createdAt: string;
  cancelledAt?: string;
  /** Set once the passenger has rated the host for this ride. */
  rated?: boolean;
  rating?: number;
  /** The passenger said this ride never happened, so they are not asked to rate it. */
  ratingSkipped?: boolean;
}

/** One passenger's rating of a host. It names only the host, so it stays anonymous and outlives the booking. */
export interface PoolingRating {
  id: string;
  hostUserId: string;
  hostEmail?: string;
  rating: number;
  createdAt: string;
}

const POOLING_CANCEL_WINDOW_MS = 60 * 60 * 1000; // 1 hour from booking creation

export interface PoolingChatMessage {
  id: string;
  senderUserId: string;
  senderEmail?: string;
  senderName: string;
  senderRole: 'host' | 'passenger';
  text: string;
  createdAt: string;
}

export interface PoolingChatThread {
  id: string;
  rideId: string;
  rideFrom: string;
  rideTo: string;
  rideDate: string;
  rideTime: string;
  vehicleType: 'car' | 'bike' | 'scooty';
  rcNumber?: string;
  pricePerSeat: number;
  hostUserId: string;
  hostName: string;
  hostCollege: string;
  passengerUserId: string;
  passengerEmail?: string;
  passengerName: string;
  messages: PoolingChatMessage[];
  updatedAt: string;
}

/** A student waiting for a ride on one route and date. */
export interface PoolingRideAlert {
  id: string;
  userId: string;
  email: string;
  from: string;
  to: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  date: string;
  notifiedRideIds: string[];
  createdAt: string;
}

/** One person has blocked another. Neither can message the other or book the other's rides. */
export interface PoolingBlock {
  id: string;
  blockerUserId: string;
  blockerEmail?: string;
  blockedUserId: string;
  blockedEmail?: string;
  createdAt: string;
}

const REPORT_REASONS = {
  harassment: 'Harassment or rude messages',
  unsafe: 'Unsafe behaviour',
  fake: 'Fake profile or wrong details',
  money: 'Asking for extra money',
  other: 'Something else',
} as const;

export interface PoolingReport {
  id: string;
  rideId: string;
  reason: keyof typeof REPORT_REASONS;
  note?: string;
  reporterUserId: string;
  reporterEmail?: string;
  reporterName: string;
  reportedUserId: string;
  reportedEmail?: string;
  reportedName: string;
  reportedRole: 'host' | 'passenger';
  from: string;
  to: string;
  date: string;
  time: string;
  messages: Array<Pick<PoolingChatMessage, 'senderName' | 'senderRole' | 'text' | 'createdAt'>>;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string;
}

export interface StudentCollegeDetails {
  collegeName?: string;
  collegeIdFrontUrl?: string;
  collegeIdBackUrl?: string;
  universityEmail?: string;
  updatedAt?: string;
}

const poolingProfiles = new Map<string, PoolingProfile>();
export const poolingRides = new Map<string, PoolingRide>();
const poolingBookings = new Map<string, PoolingBooking>();
const poolingChats = new Map<string, PoolingChatThread>();
const poolingAlerts = new Map<string, PoolingRideAlert>();
const poolingBlocks = new Map<string, PoolingBlock>();
const poolingReports = new Map<string, PoolingReport>();
const poolingRatings = new Map<string, PoolingRating>();
const terminatedEmails = new Set<string>();
const accountPhones = new Map<string, string>();
const accountUniversityEmails = new Map<string, string>();
const accountStudentProfiles = new Map<string, StudentCollegeDetails>();

const DATA_FILE = path.join(__dirname, '../../pooling_store.json');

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

function isValidEmailFormat(val: string): boolean {
  const email = String(val || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const domain = email.split('@')[1] || '';
  if (!domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  return true;
}

function loadLocalStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (Array.isArray(raw.profiles)) raw.profiles.forEach(([k, v]: [string, PoolingProfile]) => poolingProfiles.set(k, v));
      if (Array.isArray(raw.rides)) raw.rides.forEach(([k, v]: [string, PoolingRide]) => poolingRides.set(k, v));
      if (Array.isArray(raw.bookings)) raw.bookings.forEach(([k, v]: [string, PoolingBooking]) => poolingBookings.set(k, v));
      if (Array.isArray(raw.chats)) raw.chats.forEach(([k, v]: [string, PoolingChatThread]) => poolingChats.set(k, v));
      if (Array.isArray(raw.alerts)) raw.alerts.forEach(([k, v]: [string, PoolingRideAlert]) => poolingAlerts.set(k, v));
      if (Array.isArray(raw.blocks)) raw.blocks.forEach(([k, v]: [string, PoolingBlock]) => poolingBlocks.set(k, v));
      if (Array.isArray(raw.reports)) raw.reports.forEach(([k, v]: [string, PoolingReport]) => poolingReports.set(k, v));
      if (Array.isArray(raw.ratings)) raw.ratings.forEach(([k, v]: [string, PoolingRating]) => poolingRatings.set(k, v));
      if (Array.isArray(raw.terminatedEmails)) raw.terminatedEmails.forEach((em: string) => {
        if (typeof em === 'string' && em.trim()) terminatedEmails.add(em.trim().toLowerCase());
      });
      if (Array.isArray(raw.accountPhones)) raw.accountPhones.forEach(([k, v]: [string, string]) => {
        if (typeof k === 'string' && typeof v === 'string' && v.trim()) accountPhones.set(k, v.trim());
      });
      if (Array.isArray(raw.accountUniversityEmails)) raw.accountUniversityEmails.forEach(([k, v]: [string, string]) => {
        if (typeof k === 'string' && typeof v === 'string' && v.trim()) accountUniversityEmails.set(k, v.trim().toLowerCase());
      });
      if (Array.isArray(raw.accountStudentProfiles)) raw.accountStudentProfiles.forEach(([k, v]: [string, StudentCollegeDetails]) => {
        if (typeof k === 'string' && v && typeof v === 'object') accountStudentProfiles.set(k, v);
      });
    }
  } catch (err) {
    console.warn('[Pooling] Local store load notice:', err);
  }
}
loadLocalStore();

let poolingWriteQueue = Promise.resolve();

function writeLocalStore() {
  const payload = JSON.stringify(
    {
      profiles: Array.from(poolingProfiles.entries()),
      rides: Array.from(poolingRides.entries()),
      bookings: Array.from(poolingBookings.entries()),
      chats: Array.from(poolingChats.entries()),
      alerts: Array.from(poolingAlerts.entries()),
      blocks: Array.from(poolingBlocks.entries()),
      reports: Array.from(poolingReports.entries()),
      ratings: Array.from(poolingRatings.entries()),
      terminatedEmails: Array.from(terminatedEmails.values()),
      accountPhones: Array.from(accountPhones.entries()),
      accountUniversityEmails: Array.from(accountUniversityEmails.entries()),
      accountStudentProfiles: Array.from(accountStudentProfiles.entries()),
    },
    null,
    2
  );
  poolingWriteQueue = poolingWriteQueue.then(async () => {
    const tmp = `${DATA_FILE}.tmp`;
    await fs.promises.writeFile(tmp, payload, 'utf8');
    await fs.promises.rename(tmp, DATA_FILE);
  }).catch((err) => {
    console.warn('[Pooling] Local store write notice:', err);
  });
}

function currentPoolingRecords(): MarketplaceRecord[] {
  return [
    ...Array.from(poolingProfiles, ([id, data]) => ({ scope: 'pooling_profile' as const, id, data })),
    ...Array.from(poolingRides, ([id, data]) => ({ scope: 'pooling_ride' as const, id, data })),
    ...Array.from(poolingBookings, ([id, data]) => ({ scope: 'pooling_booking' as const, id, data })),
    ...Array.from(poolingChats, ([id, data]) => ({ scope: 'pooling_chat' as const, id, data })),
    ...Array.from(poolingAlerts, ([id, data]) => ({ scope: 'pooling_alert' as const, id, data })),
    ...Array.from(poolingBlocks, ([id, data]) => ({ scope: 'pooling_block' as const, id, data })),
    ...Array.from(poolingReports, ([id, data]) => ({ scope: 'pooling_report' as const, id, data })),
    ...Array.from(poolingRatings, ([id, data]) => ({ scope: 'pooling_rating' as const, id, data })),
    ...Array.from(terminatedEmails, (email) => ({ scope: 'pooling_blocked' as const, id: email, data: { email } })),
    ...Array.from(accountPhones, ([id, phone]) => ({ scope: 'account_phone' as const, id, data: { phone } })),
    ...Array.from(accountUniversityEmails, ([id, universityEmail]) => ({ scope: 'account_university_email' as const, id, data: { universityEmail } })),
    ...Array.from(accountStudentProfiles, ([id, data]) => ({ scope: 'account_student_profile' as const, id, data })),
  ];
}

const recordKey = ({ scope, id }: { scope: string; id: string }) => `${scope}:${id}`;
let persisted = new Map<string, { record: MarketplaceRecord; json: string }>();
let lastRefresh = 0;
let lastRidesRefresh = 0;
let version = 0;
let refreshPromise: Promise<void> | undefined;
let ridesRefreshPromise: Promise<void> | undefined;
let writeQueue = Promise.resolve();

async function syncPoolingRidesFromDb(force = false) {
  if (!usesMarketplaceDatabase) return;
  if (lastRefresh === 0) {
    await refreshPoolingStore(true);
    return;
  }
  if (!force && Date.now() - lastRidesRefresh < 700) return;
  ridesRefreshPromise ??= (async () => {
    const rev = version;
    const rows = await Promise.race([
      readPoolingRidesOnly(),
      new Promise<MarketplaceRecord[]>((_, reject) => setTimeout(() => reject(new Error('Rides sync timeout')), 1400)),
    ]);
    if (rev !== version) return;
    const seenIds = new Set<string>();
    for (const { id, data } of rows) {
      seenIds.add(id);
      const ride = data as PoolingRide;
      poolingRides.set(id, ride);
      const rec: MarketplaceRecord = { scope: 'pooling_ride', id, data: ride };
      persisted.set(recordKey(rec), { record: rec, json: JSON.stringify(ride) });
    }
    for (const existingId of Array.from(poolingRides.keys())) {
      if (!seenIds.has(existingId)) {
        poolingRides.delete(existingId);
        persisted.delete(recordKey({ scope: 'pooling_ride', id: existingId }));
      }
    }
    lastRidesRefresh = Date.now();
  })()
    .catch((err) => {
      console.warn('[Pooling] Rides sync notice:', err?.message);
    })
    .finally(() => {
      ridesRefreshPromise = undefined;
    });
  await ridesRefreshPromise;
}

export function poolingLoaded() {
  return !usesMarketplaceDatabase || lastRefresh > 0;
}

export async function refreshPoolingStore(force = false) {
  if (!usesMarketplaceDatabase) return;
  if (!force && Date.now() - lastRefresh < 3000) return;
  refreshPromise ??= (async () => {
    await writeQueue;
    const rev = version;
    let records = await Promise.race([
      readPoolingRecords(),
      new Promise<MarketplaceRecord[]>((_, reject) => setTimeout(() => reject(new Error('DB refresh timeout')), lastRefresh === 0 ? 12000 : 1800)),
    ]);
    if (lastRefresh === 0 && records.length === 0) {
      const localSeed = currentPoolingRecords();
      if (localSeed.length > 0) {
        await seedMarketplaceRecords(localSeed).catch(() => {});
        records = await readPoolingRecords();
      }
    }
    if (rev !== version) return;
    poolingProfiles.clear();
    poolingRides.clear();
    poolingBookings.clear();
    poolingChats.clear();
    poolingAlerts.clear();
    poolingBlocks.clear();
    poolingReports.clear();
    poolingRatings.clear();
    terminatedEmails.clear();
    accountPhones.clear();
    accountUniversityEmails.clear();
    accountStudentProfiles.clear();
    for (const { scope, id, data } of records) {
      if (scope === 'pooling_profile') poolingProfiles.set(id, data as PoolingProfile);
      if (scope === 'pooling_ride') poolingRides.set(id, data as PoolingRide);
      if (scope === 'pooling_booking') poolingBookings.set(id, data as PoolingBooking);
      if (scope === 'pooling_chat') poolingChats.set(id, data as PoolingChatThread);
      if (scope === 'pooling_alert') poolingAlerts.set(id, data as PoolingRideAlert);
      if (scope === 'pooling_block') poolingBlocks.set(id, data as PoolingBlock);
      if (scope === 'pooling_report') poolingReports.set(id, data as PoolingReport);
      if (scope === 'pooling_rating') poolingRatings.set(id, data as PoolingRating);
      if (scope === 'pooling_blocked') terminatedEmails.add(String((data as any)?.email || id).trim().toLowerCase());
      if (scope === 'account_phone') {
        const ph = String((data as any)?.phone || '').trim();
        if (ph) accountPhones.set(id, ph);
      }
      if (scope === 'account_university_email') {
        const ue = String((data as any)?.universityEmail || '').trim().toLowerCase();
        if (ue) accountUniversityEmails.set(id, ue);
      }
      if (scope === 'account_student_profile' && data && typeof data === 'object') {
        accountStudentProfiles.set(id, data as StudentCollegeDetails);
      }
    }
    persisted = new Map(records.map(record => [recordKey(record), { record, json: JSON.stringify(record.data) }]));
    const nowTs = Date.now();
    lastRefresh = nowTs;
    lastRidesRefresh = nowTs;
  })()
    .catch((err) => {
      console.warn('[Pooling] Refresh PostgreSQL notice:', err?.message);
    })
    .finally(() => {
      refreshPromise = undefined;
    });
  await refreshPromise;
}

function savePoolingStore() {
  if (!usesMarketplaceDatabase) {
    writeLocalStore();
    return Promise.resolve();
  }
  version++;
  const write = writeQueue.then(async () => {
    const records = currentPoolingRecords();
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
  writeQueue = write.catch((err) => {
    console.warn('[Pooling] Save PostgreSQL notice:', err?.message);
  });
  return write;
}

router.use(async (req, res, next) => {
  if (req.path !== '/rides/search' && !(req.method === 'POST' && req.path.endsWith('/book'))) {
    const fresh = refreshPoolingStore();
    // Reading: this server already holds the data, so a slow database never keeps someone waiting. Changes still wait for it.
    await (req.method === 'GET' && poolingLoaded() ? atMost(fresh, 200) : fresh);
  }
  // Nothing loaded yet: say so, instead of telling someone they have no bookings or chats.
  if (req.method === 'GET' && !poolingLoaded() && ['/customer-bookings', '/bookings', '/chats'].includes(req.path)) {
    return res.status(503).json({ success: false, message: 'Pooling is starting up. Please try again in a moment.' });
  }
  const { userEmail } = getUserContext(req);
  if (userEmail && isAccountTerminated(userEmail)) {
    return res.status(403).json({ success: false, message: 'This account has been terminated by After Brakes Admin.' });
  }
  next();
});

function getUserContext(req: Request) {
  const userId = String((req as any).userId || '').trim();
  const userEmail = String((req as any).userEmail || '').trim().toLowerCase();
  return { userId, userEmail };
}

function isConcreteUserId(userId?: string): boolean {
  const clean = (userId || '').trim();
  return Boolean(clean && clean !== 'fallback_user_id');
}

function findPoolingProfile(userId: string, userEmail: string): PoolingProfile | undefined {
  if (isConcreteUserId(userId) && poolingProfiles.has(`pool-${userId}`)) {
    return poolingProfiles.get(`pool-${userId}`);
  }
  for (const profile of poolingProfiles.values()) {
    if ((isConcreteUserId(userId) && profile.userId === userId) || (userEmail && profile.email?.trim().toLowerCase() === userEmail)) {
      return profile;
    }
  }
  return undefined;
}

export async function hasVerifiedPoolingProfileForUser(userId?: string, userEmail?: string): Promise<boolean> {
  const cleanUserId = String(userId || '').trim();
  const cleanEmail = String(userEmail || '').trim().toLowerCase();
  if (!cleanUserId && !cleanEmail) return false;
  await refreshPoolingStore().catch(() => {});
  return Boolean(findPoolingProfile(cleanUserId, cleanEmail)?.verified);
}

registerPoolingProfileChecker(hasVerifiedPoolingProfileForUser);

function ownsUser(targetUserId: string, targetEmail: string | undefined, userId: string, userEmail: string) {
  return Boolean(
    (isConcreteUserId(userId) && isConcreteUserId(targetUserId) && targetUserId === userId) ||
      (userEmail && targetEmail && targetEmail.trim().toLowerCase() === userEmail)
  );
}

interface PoolingPerson { userId: string; email?: string }

const hasBlocked = (block: PoolingBlock, blocker: PoolingPerson, blocked: PoolingPerson) =>
  ownsUser(block.blockerUserId, block.blockerEmail, blocker.userId, (blocker.email || '').trim().toLowerCase()) &&
  ownsUser(block.blockedUserId, block.blockedEmail, blocked.userId, (blocked.email || '').trim().toLowerCase());

const findBlock = (blocker: PoolingPerson, blocked: PoolingPerson) =>
  Array.from(poolingBlocks.values()).find(block => hasBlocked(block, blocker, blocked));

const isBlockedBetween = (a: PoolingPerson, b: PoolingPerson) => Boolean(findBlock(a, b) || findBlock(b, a));

function getPoolingRideDepartureMs(date: string, time: string): number | null {
  const cleanDate = String(date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return null;
  const match = String(time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    const endOfDay = Date.parse(`${cleanDate}T23:59:59+05:30`);
    return Number.isFinite(endOfDay) ? endOfDay : null;
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  const hh = String(Math.max(0, Math.min(23, hours))).padStart(2, '0');
  const mm = String(Math.max(0, Math.min(59, minutes))).padStart(2, '0');
  const ms = Date.parse(`${cleanDate}T${hh}:${mm}:00+05:30`);
  return Number.isFinite(ms) ? ms : null;
}

function isPoolingRideExpired(ride: Pick<PoolingRide, 'date' | 'time'>, nowMs = Date.now()): boolean {
  const departureMs = getPoolingRideDepartureMs(ride.date, ride.time);
  if (departureMs !== null) {
    return nowMs > departureMs;
  }
  const todayIst = new Date(nowMs + 330 * 60_000).toISOString().slice(0, 10);
  return String(ride.date || '').slice(0, 10) < todayIst;
}

const POOL_SPEED_KMPH = 25; // city traffic
const POOL_END_BUFFER_MS = 30 * 60_000;
const POOL_UNKNOWN_TRIP_MS = 2 * 60 * 60_000;

/** Nobody marks a ride as finished, so its end is worked out from the departure time and the length of the whole route. */
function poolingRideEndMs(booking: PoolingBooking): number | null {
  const departureMs = getPoolingRideDepartureMs(booking.date, booking.time);
  if (departureMs === null) return null;
  const { fromLat, fromLng, toLat, toLng } = booking;
  const routeKm = [fromLat, fromLng, toLat, toLng].every(Number.isFinite)
    ? calculateRoadDistanceKm(fromLat!, fromLng!, toLat!, toLng!)
    : 0;
  const km = Math.max(routeKm, Number(booking.distanceKm) || 0);
  return departureMs + (km > 0 ? (km / POOL_SPEED_KMPH) * 3_600_000 + POOL_END_BUFFER_MS : POOL_UNKNOWN_TRIP_MS);
}

/** Stars other passengers gave this host, or nothing when nobody has rated them yet. */
function hostRatingOf(hostUserId: string, hostEmail?: string): { hostRating?: number; hostRatingCount?: number } {
  let sum = 0;
  let count = 0;
  for (const entry of poolingRatings.values()) {
    if (!ownsUser(entry.hostUserId, entry.hostEmail, hostUserId, (hostEmail || '').trim().toLowerCase())) continue;
    sum += entry.rating;
    count++;
  }
  return count ? { hostRating: Math.round((sum / count) * 10) / 10, hostRatingCount: count } : {};
}

function pruneExpiredUnbookedRides(): boolean {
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
const geocodeCache = new Map<string, { lat: number; lng: number } | null>();
const GENERIC_PLACE_WORDS = new Set([
  'india', 'tamil', 'nadu', 'karnataka', 'kerala', 'andhra', 'telangana', 'maharashtra',
  'chennai', 'bengaluru', 'bangalore', 'hyderabad', 'mumbai', 'delhi', 'pune', 'coimbatore',
  'metropolitan', 'area', 'district', 'city', 'town', 'village', 'road', 'street', 'main',
  'cross', 'lane', 'avenue', 'nagar', 'colony', 'phase', 'sector', 'block', 'stage', 'gate',
  'near', 'opp', 'opposite', 'university', 'college', 'institute', 'campus', 'station', 'stop',
]);

async function resolvePlaceCoords(placeName: string): Promise<{ lat: number; lng: number } | null> {
  const key = placeName.trim().toLowerCase();
  if (!key || key.length < 2) return null;
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null;

  try {
    const clean = placeName.trim();
    const [arcRes, nomRes] = await Promise.all([
      fetch(
        `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&SingleLine=${encodeURIComponent(clean)}&countryCode=IND&category=${encodeURIComponent('POI,Address,Postal,Populated Place')}&maxLocations=1`,
        { signal: AbortSignal.timeout(1800) }
      )
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(clean)}`,
        {
          headers: { 'User-Agent': 'AfterBrakes-PoolingSearch/1.0' },
          signal: AbortSignal.timeout(1800),
        }
      )
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    const firstNom = Array.isArray(nomRes) ? nomRes[0] : undefined;
    const nomLat = firstNom?.lat ? Number(firstNom.lat) : NaN;
    const nomLng = firstNom?.lon ? Number(firstNom.lon) : NaN;

    const firstArc = (arcRes as any)?.candidates?.[0];
    const arcScore = typeof firstArc?.score === 'number' ? firstArc.score : 0;
    const arcLat = Number(firstArc?.location?.y);
    const arcLng = Number(firstArc?.location?.x);

    let coords: { lat: number; lng: number } | null = null;
    if (Number.isFinite(arcLat) && Number.isFinite(arcLng) && arcScore >= 75) {
      coords = { lat: arcLat, lng: arcLng };
    } else if (Number.isFinite(nomLat) && Number.isFinite(nomLng)) {
      coords = { lat: nomLat, lng: nomLng };
    } else if (Number.isFinite(arcLat) && Number.isFinite(arcLng) && arcScore >= 60) {
      coords = { lat: arcLat, lng: arcLng };
    }
    geocodeCache.set(key, coords);
    return coords;
  } catch {
    geocodeCache.set(key, null);
    return null;
  }
}

function getLocationDistanceKm(
  query: string,
  candidate: string,
  qLat?: number,
  qLng?: number,
  cLat?: number,
  cLng?: number,
  radiusKm = DEFAULT_POOL_RADIUS_KM
): { matched: boolean; distanceKm: number } {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return { matched: true, distanceKm: 0 };

  const hasQCoords = typeof qLat === 'number' && Number.isFinite(qLat) && typeof qLng === 'number' && Number.isFinite(qLng);
  const hasCCoords = typeof cLat === 'number' && Number.isFinite(cLat) && typeof cLng === 'number' && Number.isFinite(cLng);

  // Strict Haversine radius check when coordinates exist on both sides
  if (hasQCoords && hasCCoords) {
    const dist = calculateHaversineKm(qLat, qLng, cLat, cLng);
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
function projectPointOntoRouteSegment(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): { t: number; distanceKm: number; segmentLengthKm: number } {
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
      distanceKm: calculateHaversineKm(pLat, pLng, aLat, aLng),
      segmentLengthKm: 0,
    };
  }

  const apX = (pLng - aLng) * kmPerLng;
  const apY = (pLat - aLat) * kmPerLat;
  const t = (apX * abX + apY * abY) / lenSq;
  const clampedT = Math.max(0, Math.min(1, t));

  const closestLat = aLat + clampedT * (bLat - aLat);
  const closestLng = aLng + clampedT * (bLng - aLng);
  const distanceKm = calculateHaversineKm(pLat, pLng, closestLat, closestLng);

  return { t, distanceKm, segmentLengthKm };
}

function matchRideAlongRouteCorridor(
  qFrom: string,
  qTo: string,
  ride: PoolingRide,
  qFromLat?: number,
  qFromLng?: number,
  qToLat?: number,
  qToLng?: number,
  radiusKm = DEFAULT_POOL_RADIUS_KM
): { matched: boolean; totalDistanceKm: number } {
  const hasRideCoords =
    typeof ride.fromLat === 'number' && Number.isFinite(ride.fromLat) &&
    typeof ride.fromLng === 'number' && Number.isFinite(ride.fromLng) &&
    typeof ride.toLat === 'number' && Number.isFinite(ride.toLat) &&
    typeof ride.toLng === 'number' && Number.isFinite(ride.toLng);

  if (!hasRideCoords) return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };

  const hasQFrom = Boolean(qFrom.trim());
  const hasQTo = Boolean(qTo.trim());
  const hasQFromCoords = typeof qFromLat === 'number' && Number.isFinite(qFromLat) && typeof qFromLng === 'number' && Number.isFinite(qFromLng);
  const hasQToCoords = typeof qToLat === 'number' && Number.isFinite(qToLat) && typeof qToLng === 'number' && Number.isFinite(qToLng);

  if (hasQFrom && hasQTo) {
    if (!hasQFromCoords || !hasQToCoords) return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
    const projFrom = projectPointOntoRouteSegment(qFromLat!, qFromLng!, ride.fromLat!, ride.fromLng!, ride.toLat!, ride.toLng!);
    const projTo = projectPointOntoRouteSegment(qToLat!, qToLng!, ride.fromLat!, ride.fromLng!, ride.toLat!, ride.toLng!);
    if (projFrom.segmentLengthKm < 0.2) return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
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
    const projFrom = projectPointOntoRouteSegment(qFromLat!, qFromLng!, ride.fromLat!, ride.fromLng!, ride.toLat!, ride.toLng!);
    if (projFrom.distanceKm <= radiusKm && projFrom.t <= 0.95) {
      return { matched: true, totalDistanceKm: projFrom.distanceKm + 0.25 };
    }
  }

  if (!hasQFrom && hasQTo && hasQToCoords) {
    const projTo = projectPointOntoRouteSegment(qToLat!, qToLng!, ride.fromLat!, ride.fromLng!, ride.toLat!, ride.toLng!);
    if (projTo.distanceKm <= radiusKm && projTo.t >= 0.05) {
      return { matched: true, totalDistanceKm: projTo.distanceKm + 0.25 };
    }
  }

  return { matched: false, totalDistanceKm: Number.POSITIVE_INFINITY };
}

type TripQuery = Pick<PoolingRide, 'from' | 'to' | 'fromLat' | 'fromLng' | 'toLat' | 'toLng'>;

/** Used by both search and ride alerts, so an alert finds exactly the rides a search would. null means no match. */
function matchRideToTrip(ride: PoolingRide, trip: TripQuery, radiusKm = DEFAULT_POOL_RADIUS_KM): number | null {
  const fromMatch = getLocationDistanceKm(trip.from, ride.from, trip.fromLat, trip.fromLng, ride.fromLat, ride.fromLng, radiusKm);
  const toMatch = getLocationDistanceKm(trip.to, ride.to, trip.toLat, trip.toLng, ride.toLat, ride.toLng, radiusKm);
  if (fromMatch.matched && toMatch.matched) return fromMatch.distanceKm + toMatch.distanceKm;
  const corridor = matchRideAlongRouteCorridor(
    trip.from, trip.to, ride, trip.fromLat, trip.fromLng, trip.toLat, trip.toLng, radiusKm
  );
  return corridor.matched ? corridor.totalDistanceKm : null;
}

// GET /api/pooling/fuel-price — Resolve Indian city/state retail petrol price cleanly
const CITY_FUEL_RATES: Array<{ city: string; price: number; lat: number; lng: number; radiusKm: number; aliases: string[] }> = [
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

const STATE_FUEL_DEFAULT_RATES: Array<{ keys: string[]; defaultCity: string; price: number }> = [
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

function resolveFuelPriceForLocation(params: {
  city?: string;
  state?: string;
  location?: string;
  lat?: number;
  lng?: number;
}): { city: string; pricePerLitre: number; source: 'live' | 'fallback'; updatedDate: string | null } {
  ensureLiveFuelPricesFresh();
  const snap = getLiveFuelSnapshot();
  const qCity = String(params.city || '').trim();
  const qState = String(params.state || '').trim();
  const qLoc = String(params.location || '').trim();
  const lat = Number(params.lat);
  const lng = Number(params.lng);

  // Helper: prefer live daily price for a city, then live price for its state, then static baseline
  const priceWithLive = (cityName: string, stateName: string | undefined, fallbackPrice: number) => {
    const liveCity = getLiveCityFuelPrice(cityName);
    if (liveCity !== undefined) return { price: liveCity, source: 'live' as const };
    if (stateName) {
      const liveState = getLiveStateFuelPrice(stateName);
      if (liveState !== undefined) return { price: liveState, source: 'live' as const };
    }
    return { price: fallbackPrice, source: 'fallback' as const };
  };

  const inferStateForCity = (cityLower: string): string | undefined => {
    if (['chennai', 'vellore', 'coimbatore', 'madurai', 'tiruchirappalli', 'salem', 'erode', 'tiruppur', 'thanjavur'].includes(cityLower)) return 'tamil nadu';
    if (['bengaluru', 'bangalore', 'mysuru', 'mangaluru', 'hubballi'].includes(cityLower)) return 'karnataka';
    if (['mumbai', 'pune', 'nagpur', 'nashik', 'thane'].includes(cityLower)) return 'maharashtra';
    if (['hyderabad', 'warangal'].includes(cityLower)) return 'telangana';
    if (['visakhapatnam', 'vijayawada', 'tirupati'].includes(cityLower)) return 'andhra pradesh';
    if (['kochi', 'thiruvananthapuram', 'kozhikode'].includes(cityLower)) return 'kerala';
    if (['delhi', 'new delhi'].includes(cityLower)) return 'delhi';
    if (['noida', 'lucknow', 'kanpur', 'varanasi', 'agra'].includes(cityLower)) return 'uttar pradesh';
    if (['gurugram', 'gurgaon', 'faridabad'].includes(cityLower)) return 'haryana';
    if (['chandigarh'].includes(cityLower)) return 'chandigarh';
    if (['jaipur', 'udaipur', 'jodhpur'].includes(cityLower)) return 'rajasthan';
    if (['ahmedabad', 'surat', 'vadodara', 'rajkot'].includes(cityLower)) return 'gujarat';
    if (['kolkata'].includes(cityLower)) return 'west bengal';
    if (['bhubaneswar'].includes(cityLower)) return 'odisha';
    if (['patna'].includes(cityLower)) return 'bihar';
    if (['bhopal', 'indore'].includes(cityLower)) return 'madhya pradesh';
    if (['raipur'].includes(cityLower)) return 'chhattisgarh';
    if (['ranchi'].includes(cityLower)) return 'jharkhand';
    if (['guwahati'].includes(cityLower)) return 'assam';
    if (['dehradun'].includes(cityLower)) return 'uttarakhand';
    if (['puducherry', 'pondicherry'].includes(cityLower)) return 'puducherry';
    if (['panaji', 'goa'].includes(cityLower)) return 'goa';
    return undefined;
  };

  if (qCity) {
    const directLiveCity = getLiveCityFuelPrice(qCity);
    if (directLiveCity !== undefined) {
      return { city: qCity, pricePerLitre: directLiveCity, source: 'live', updatedDate: snap.updatedDate };
    }
  }

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    let best: { city: string; price: number; dist: number } | null = null;
    for (const c of CITY_FUEL_RATES) {
      const dist = calculateHaversineKm(lat, lng, c.lat, c.lng);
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
  const stateHit = STATE_FUEL_DEFAULT_RATES.find(s =>
    s.keys.some(k => stateHay.includes(k))
  );
  if (stateHit) {
    const liveState = getLiveStateFuelPrice(stateHit.defaultCity) ?? stateHit.keys.map(k => getLiveStateFuelPrice(k)).find(v => v !== undefined);
    return {
      city: qCity || stateHit.defaultCity,
      pricePerLitre: liveState ?? stateHit.price,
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

function calculateRoadDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return roadDistanceKm(calculateHaversineKm(lat1, lng1, lat2, lng2));
}

/** What anyone may see before booking. The host's phone, email and account id stay private until then. */
function toPublicRide(ride: PoolingRide) {
  const { hostPhone: _phone, hostEmail: _email, hostUserId: _userId, ...publicRide } = ride;
  return { ...publicRide, ...hostRatingOf(ride.hostUserId, ride.hostEmail) };
}

/** Hosts see who is coming and how to reach them, not the photos of their ID card or how that person rated them. */
function toHostBooking(booking: PoolingBooking) {
  const {
    passengerCollegeIdFrontUrl: _front, passengerCollegeIdBackUrl: _back,
    rated: _rated, rating: _rating, ratingSkipped: _skipped, ...hostBooking
  } = booking;
  const endsAt = poolingRideEndMs(booking);
  return { ...hostBooking, ...(endsAt ? { endsAt } : {}) };
}

function calculateHailerTripFare(params: {
  ride: PoolingRide;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
}): { pricePerSeat: number; distanceKm?: number; mileageKmpl: number; fuelPricePerLitre: number } {
  const { ride } = params;
  const mileageKmpl = resolveMileage(ride.mileageKmpl, ride.vehicleType);

  const fuelPricePerLitre =
    typeof ride.fuelPricePerLitre === 'number' && Number.isFinite(ride.fuelPricePerLitre) && ride.fuelPricePerLitre > 0
      ? ride.fuelPricePerLitre
      : resolveFuelPriceForLocation({
          location: ride.from,
          lat: ride.fromLat,
          lng: ride.fromLng,
        }).pricePerLitre;

  const hasTripCoords =
    typeof params.pickupLat === 'number' && Number.isFinite(params.pickupLat) &&
    typeof params.pickupLng === 'number' && Number.isFinite(params.pickupLng) &&
    typeof params.dropLat === 'number' && Number.isFinite(params.dropLat) &&
    typeof params.dropLng === 'number' && Number.isFinite(params.dropLng);

  const hasRideCoords =
    typeof ride.fromLat === 'number' && Number.isFinite(ride.fromLat) &&
    typeof ride.fromLng === 'number' && Number.isFinite(ride.fromLng) &&
    typeof ride.toLat === 'number' && Number.isFinite(ride.toLat) &&
    typeof ride.toLng === 'number' && Number.isFinite(ride.toLng);

  let distanceKm: number | undefined;
  if (hasTripCoords) {
    distanceKm = calculateRoadDistanceKm(params.pickupLat!, params.pickupLng!, params.dropLat!, params.dropLng!);
  } else if (hasRideCoords) {
    distanceKm = calculateRoadDistanceKm(ride.fromLat!, ride.fromLng!, ride.toLat!, ride.toLng!);
  }

  if (distanceKm !== undefined) {
    const pricePerSeat = fuelSharePerSeat({ distanceKm, mileageKmpl, fuelPricePerLitre, seatsOffered: ride.totalSeats });
    return { pricePerSeat, distanceKm, mileageKmpl, fuelPricePerLitre };
  }

  const fallbackFare =
    typeof ride.pricePerSeat === 'number' && Number.isFinite(ride.pricePerSeat) && ride.pricePerSeat > 0
      ? Math.min(1000, Math.max(1, Math.round(ride.pricePerSeat)))
      : 50;
  return { pricePerSeat: fallbackFare, mileageKmpl, fuelPricePerLitre };
}

router.get('/fuel-price', (req: Request, res: Response) => {
  const result = resolveFuelPriceForLocation({
    city: String(req.query.city || ''),
    state: String(req.query.state || ''),
    location: String(req.query.location || ''),
    lat: Number(req.query.lat),
    lng: Number(req.query.lng),
  });
  return res.json({ success: true, ...result });
});

router.get('/fuel-prices/live', (_req: Request, res: Response) => {
  ensureLiveFuelPricesFresh();
  return res.json({ success: true, ...getLiveFuelSnapshot() });
});

// GET /api/pooling/profile
router.get('/profile', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const profile = findPoolingProfile(userId, userEmail);
  const studentDetails = resolveUserStudentDetails(userId, userEmail);
  const prefillName = profile?.name || getUserProfileForUser(userId, userEmail)?.name || '';
  const prefillPhone = profile?.phone || (await resolveUserPhone(userId, userEmail, ''));
  const prefillUniversityEmail =
    profile?.universityEmail ||
    studentDetails.universityEmail ||
    resolveUserUniversityEmail(userId, userEmail);
  const prefillCollegeName = profile?.collegeName || studentDetails.collegeName || '';
  const prefillCollegeIdFrontUrl = profile?.collegeIdFrontUrl || studentDetails.collegeIdFrontUrl || '';
  const prefillCollegeIdBackUrl = profile?.collegeIdBackUrl || studentDetails.collegeIdBackUrl || '';
  return res.json({
    success: true,
    hasProfile: Boolean(profile?.verified),
    profile: profile
      ? {
          ...profile,
          ...(prefillName && !profile.name ? { name: prefillName } : {}),
          ...(prefillUniversityEmail ? { universityEmail: prefillUniversityEmail } : {}),
          ...hostRatingOf(profile.userId, profile.email),
        }
      : null,
    prefill: {
      name: prefillName || '',
      phone: prefillPhone || '',
      universityEmail: prefillUniversityEmail || '',
      collegeName: prefillCollegeName,
      collegeIdFrontUrl: prefillCollegeIdFrontUrl,
      collegeIdBackUrl: prefillCollegeIdBackUrl,
    },
  });
});

// POST /api/pooling/profile
router.post('/profile', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }

  // Enforce mutual exclusivity: an account can host either Rentals OR Student Pooling, not both
  const dealerCheck = await findDealerForUser(userId, userEmail).catch(() => ({ isDealer: false, isPendingReview: false }));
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
  const resolvedUniEmail = String(universityEmail || existing?.universityEmail || storedStudent.universityEmail || resolveUserUniversityEmail(userId, userEmail) || '')
    .trim()
    .toLowerCase();
  const resolvedCollegeName = String(collegeName || existing?.collegeName || storedStudent.collegeName || '').trim();
  const resolvedCollegeIdFrontUrl = String(collegeIdFrontUrl || existing?.collegeIdFrontUrl || storedStudent.collegeIdFrontUrl || '').trim();
  const resolvedCollegeIdBackUrl = String(collegeIdBackUrl || existing?.collegeIdBackUrl || storedStudent.collegeIdBackUrl || '').trim();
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

  const id = existing?.id || (userId ? `pool-${userId}` : `pool-${Date.now()}`);
  const now = new Date().toISOString();

  const record: PoolingProfile = {
    id,
    userId: userId || existing?.userId || id,
    email: userEmail || existing?.email || '',
    name: String(name || existing?.name || userEmail?.split('@')[0] || 'Student').trim(),
    phone: String(phone).trim(),
    universityEmail: resolvedUniEmail,
    collegeName: resolvedCollegeName,
    collegeIdFrontUrl: resolvedCollegeIdFrontUrl,
    collegeIdBackUrl: resolvedCollegeIdBackUrl,
    dlUrl: String(dlUrl),
    dlBackUrl: String(dlBackUrl),
    upiId: String(upiId).trim(),
    verified: true,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  poolingProfiles.set(id, record);
  if (record.name) {
    for (const ride of poolingRides.values()) {
      if (ownsUser(ride.hostUserId, ride.hostEmail, record.userId, record.email || '') && ride.hostName !== record.name) {
        ride.hostName = record.name;
      }
    }
    for (const booking of poolingBookings.values()) {
      const rideHostEmail = poolingRides.get(booking.rideId)?.hostEmail || '';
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
    saveUserToStore(record.userId, record.email, record.name, record.phone, record.universityEmail);
    if (record.name) {
      void prisma.user
        .updateMany({
          where: { email: { equals: record.email, mode: 'insensitive' } },
          data: { name: record.name },
        })
        .catch(() => {});
    }
  }
  lastRefresh = Date.now();
  await savePoolingStore();

  return res.json({
    success: true,
    message: 'Student pooling verification saved.',
    profile: record,
  });
});

function normalizePhoneDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : '';
}

export async function resolveUserPhone(
  userId?: string,
  email?: string,
  fallback?: string,
  userNameHint?: string
): Promise<string> {
  const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
  const cleanEmail = (email || '').trim().toLowerCase();
  const cachePhone = (found: string) => {
    const clean = found.trim();
    if (!clean) return '';
    if (cleanEmail) accountPhones.set(`email:${cleanEmail}`, clean);
    if (cleanUserId) accountPhones.set(`id:${cleanUserId}`, clean);
    return clean;
  };

  const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
  if (poolingProf?.phone && poolingProf.phone.trim()) {
    return cachePhone(poolingProf.phone);
  }
  const memUser = getUserProfileForUser(cleanUserId, cleanEmail);
  if (
    memUser?.phone &&
    memUser.phone.trim() &&
    ((cleanEmail && memUser.email?.trim().toLowerCase() === cleanEmail) ||
      (cleanUserId && memUser.id === cleanUserId))
  ) {
    return cachePhone(memUser.phone);
  }
  if (cleanEmail) {
    const cached = accountPhones.get(`email:${cleanEmail}`)?.trim();
    if (cached) return cached;
  }
  if (cleanUserId) {
    const cached = accountPhones.get(`id:${cleanUserId}`)?.trim();
    if (cached) return cached;
  }
  for (const ride of poolingRides.values()) {
    if (ownsUser(ride.hostUserId, ride.hostEmail, cleanUserId, cleanEmail) && ride.hostPhone?.trim()) {
      return cachePhone(ride.hostPhone);
    }
  }
  for (const booking of poolingBookings.values()) {
    if (
      ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail) &&
      booking.passengerPhone?.trim()
    ) {
      return cachePhone(booking.passengerPhone);
    }
    const ride = poolingRides.get(booking.rideId);
    if (
      ownsUser(booking.hostUserId, ride?.hostEmail, cleanUserId, cleanEmail) &&
      booking.hostPhone?.trim()
    ) {
      return cachePhone(booking.hostPhone);
    }
  }
  for (const dealer of memoryDealers.values()) {
    if (ownsUser(dealer.userId, dealer.email, cleanUserId, cleanEmail) && dealer.phone?.trim()) {
      return cachePhone(dealer.phone);
    }
  }
  const cleanFallback = (fallback || '').trim();
  if (cleanFallback) {
    return cachePhone(cleanFallback);
  }
  if (cleanUserId || cleanEmail) {
    try {
      const [recentRental, dealerMatch] = await Promise.all([
        Promise.race([
          prisma.booking.findFirst({
            where: {
              OR: [
                ...(cleanUserId ? [{ userId: cleanUserId }] : []),
                ...(cleanEmail ? [{ customerEmail: { equals: cleanEmail, mode: 'insensitive' as const } }] : []),
              ],
            },
            orderBy: { createdAt: 'desc' },
            select: { customerPhone: true },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
        ]),
        Promise.race([
          prisma.dealer.findFirst({
            where: {
              OR: [
                ...(cleanUserId ? [{ userId: cleanUserId }] : []),
                ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' as const } }] : []),
              ],
            },
            select: { phone: true },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
        ]),
      ]);
      const dbFound = recentRental?.customerPhone?.trim() || dealerMatch?.phone?.trim() || '';
      if (dbFound) {
        return cachePhone(dbFound);
      }
    } catch {}
  }

  // Legacy booking fallback: if an older record lacked email or unified userId,
  // resolve by exact full name ONLY when all matching user/profile records share one unambiguous phone.
  const cleanName = String(userNameHint || '').trim().toLowerCase();
  if (cleanName.length >= 2) {
    const candidatePhones = new Map<string, string>();
    const recordCandidate = (rawName?: string, rawPhone?: string) => {
      if (!rawName || !rawPhone) return;
      if (rawName.trim().toLowerCase() !== cleanName) return;
      const digits = normalizePhoneDigits(rawPhone);
      if (digits) candidatePhones.set(digits, rawPhone.trim());
    };
    for (const p of poolingProfiles.values()) recordCandidate(p.name, p.phone);
    for (const u of memoryUsers.values()) recordCandidate(u.name, u.phone);
    for (const d of memoryDealers.values()) recordCandidate(d.ownerName || d.businessName, d.phone);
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
}

export function resolveUserUniversityEmail(
  userId?: string,
  email?: string,
  fallback?: string
): string {
  const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
  const cleanEmail = (email || '').trim().toLowerCase();

  const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
  if (poolingProf?.universityEmail && isValidEmailFormat(poolingProf.universityEmail)) {
    return poolingProf.universityEmail.trim().toLowerCase();
  }
  if (cleanEmail && accountUniversityEmails.has(`email:${cleanEmail}`)) {
    return accountUniversityEmails.get(`email:${cleanEmail}`)!;
  }
  if (cleanUserId && accountUniversityEmails.has(`id:${cleanUserId}`)) {
    return accountUniversityEmails.get(`id:${cleanUserId}`)!;
  }
  const memUser = getUserProfileForUser(cleanUserId, cleanEmail);
  if (memUser?.universityEmail && isValidEmailFormat(memUser.universityEmail)) {
    return memUser.universityEmail.trim().toLowerCase();
  }
  return fallback && isValidEmailFormat(fallback) ? fallback.trim().toLowerCase() : '';
}

export function syncUserUniversityEmail(
  userId?: string,
  email?: string,
  universityEmail?: string
): void {
  const cleanUni = String(universityEmail || '').trim().toLowerCase();
  if (!isValidEmailFormat(cleanUni)) return;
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

export function resolveUserStudentDetails(
  userId?: string,
  email?: string
): {
  collegeName: string;
  collegeIdFrontUrl: string;
  collegeIdBackUrl: string;
  universityEmail: string;
} {
  const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
  const cleanEmail = (email || '').trim().toLowerCase();

  const poolingProf = findPoolingProfile(cleanUserId, cleanEmail);
  const byEmail = cleanEmail ? accountStudentProfiles.get(`email:${cleanEmail}`) : undefined;
  const byId = cleanUserId ? accountStudentProfiles.get(`id:${cleanUserId}`) : undefined;

  const collegeName = String(
    poolingProf?.collegeName || byEmail?.collegeName || byId?.collegeName || ''
  ).trim();
  const collegeIdFrontUrl = String(
    poolingProf?.collegeIdFrontUrl || byEmail?.collegeIdFrontUrl || byId?.collegeIdFrontUrl || ''
  ).trim();
  const collegeIdBackUrl = String(
    poolingProf?.collegeIdBackUrl || byEmail?.collegeIdBackUrl || byId?.collegeIdBackUrl || ''
  ).trim();
  const universityEmail = resolveUserUniversityEmail(
    cleanUserId,
    cleanEmail,
    byEmail?.universityEmail || byId?.universityEmail || ''
  );

  return { collegeName, collegeIdFrontUrl, collegeIdBackUrl, universityEmail };
}

export function syncUserStudentDetails(
  userId?: string,
  email?: string,
  details?: StudentCollegeDetails
): void {
  if (!details) return;
  const cleanUserId = isConcreteUserId(userId) ? (userId || '').trim() : '';
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanUserId && !cleanEmail) return;

  const existingEmail = cleanEmail ? accountStudentProfiles.get(`email:${cleanEmail}`) : undefined;
  const existingId = cleanUserId ? accountStudentProfiles.get(`id:${cleanUserId}`) : undefined;
  const nextCollegeName = String(details.collegeName || existingEmail?.collegeName || existingId?.collegeName || '').trim();
  const nextFront = String(details.collegeIdFrontUrl || existingEmail?.collegeIdFrontUrl || existingId?.collegeIdFrontUrl || '').trim();
  const nextBack = String(details.collegeIdBackUrl || existingEmail?.collegeIdBackUrl || existingId?.collegeIdBackUrl || '').trim();
  const rawUni = String(details.universityEmail || existingEmail?.universityEmail || existingId?.universityEmail || '').trim().toLowerCase();
  const nextUni = isValidEmailFormat(rawUni) ? rawUni : '';

  if (!nextCollegeName && !nextFront && !nextBack && !nextUni) return;

  const nextRecord: StudentCollegeDetails = {
    ...(nextCollegeName ? { collegeName: nextCollegeName } : {}),
    ...(nextFront ? { collegeIdFrontUrl: nextFront } : {}),
    ...(nextBack ? { collegeIdBackUrl: nextBack } : {}),
    ...(nextUni ? { universityEmail: nextUni } : {}),
    updatedAt: new Date().toISOString(),
  };

  let changed = false;
  const keysToWrite = [
    ...(cleanEmail ? [`email:${cleanEmail}`] : []),
    ...(cleanUserId ? [`id:${cleanUserId}`] : []),
  ];
  for (const k of keysToWrite) {
    const prev = accountStudentProfiles.get(k);
    if (
      prev?.collegeName !== nextRecord.collegeName ||
      prev?.collegeIdFrontUrl !== nextRecord.collegeIdFrontUrl ||
      prev?.collegeIdBackUrl !== nextRecord.collegeIdBackUrl ||
      prev?.universityEmail !== nextRecord.universityEmail
    ) {
      accountStudentProfiles.set(k, nextRecord);
      changed = true;
    }
  }

  const prof = findPoolingProfile(cleanUserId, cleanEmail);
  if (prof) {
    if (nextCollegeName && !prof.collegeName) { prof.collegeName = nextCollegeName; changed = true; }
    if (nextFront && !prof.collegeIdFrontUrl) { prof.collegeIdFrontUrl = nextFront; changed = true; }
    if (nextBack && !prof.collegeIdBackUrl) { prof.collegeIdBackUrl = nextBack; changed = true; }
    if (nextUni && !prof.universityEmail) { prof.universityEmail = nextUni; changed = true; }
  }

  for (const booking of poolingBookings.values()) {
    if (ownsUser(booking.passengerUserId, booking.passengerEmail, cleanUserId, cleanEmail)) {
      if (nextCollegeName && booking.passengerCollegeName !== nextCollegeName) { booking.passengerCollegeName = nextCollegeName; changed = true; }
      if (nextFront && booking.passengerCollegeIdFrontUrl !== nextFront) { booking.passengerCollegeIdFrontUrl = nextFront; changed = true; }
      if (nextBack && booking.passengerCollegeIdBackUrl !== nextBack) { booking.passengerCollegeIdBackUrl = nextBack; changed = true; }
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

export async function syncUserPhoneAcrossPooling(
  userId?: string,
  email?: string,
  phone?: string
): Promise<void> {
  const cleanPhone = String(phone || '').trim();
  if (!cleanPhone) return;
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

  for (const ride of poolingRides.values()) {
    if (ownsUser(ride.hostUserId, ride.hostEmail, cleanUserId, cleanEmail)) {
      if (ride.hostPhone !== cleanPhone) {
        ride.hostPhone = cleanPhone;
        changed = true;
      }
    }
  }

  for (const booking of poolingBookings.values()) {
    const rideHostEmail = poolingRides.get(booking.rideId)?.hostEmail || '';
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
    await savePoolingStore();
  }
}

// GET /api/pooling/my-rides
router.get('/my-rides', authenticateDealerUser, (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  pruneExpiredUnbookedRides();
  const rides = Array.from(poolingRides.values())
    .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail) && !isPoolingRideExpired(r))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(ride => ({ ...ride, pricePerSeat: calculateHailerTripFare({ ride }).pricePerSeat }));

  return res.json({ success: true, rides });
});

// POST /api/pooling/rides
router.post('/rides', authenticateDealerUser, async (req: Request, res: Response) => {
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
  const localToday = new Date(nowLocal.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  if (cleanDate < localToday || isPoolingRideExpired({ date: cleanDate, time: String(time).trim() })) {
    return res.status(400).json({ success: false, message: 'Past dates or departure times cannot be selected for a ride.' });
  }
  const normalizedVehicleType: PoolingRide['vehicleType'] =
    vehicleType === 'scooty' ? 'scooty' : vehicleType === 'bike' ? 'bike' : 'car';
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

  let resolvedFromLat = parseCoordinate(fromLat, 90);
  let resolvedFromLng = parseCoordinate(fromLng, 180);
  let resolvedToLat = parseCoordinate(toLat, 90);
  let resolvedToLng = parseCoordinate(toLng, 180);

  // The fare depends on the distance, so a ride is only published once both ends are located.
  if (resolvedFromLat === undefined || resolvedFromLng === undefined || resolvedToLat === undefined || resolvedToLng === undefined) {
    // A lookup that failed earlier may only have been a timeout, so try those again.
    for (const place of [String(from), String(to)]) {
      const key = place.trim().toLowerCase();
      if (geocodeCache.get(key) === null) geocodeCache.delete(key);
    }
    const [foundFrom, foundTo] = await Promise.all([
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
  const rawClientId = String(req.body?.id || '').trim();
  const id =
    /^ride-\d+-\d{1,6}$/.test(rawClientId) && !poolingRides.has(rawClientId)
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

  const ride: PoolingRide = {
    id,
    hostUserId: profile.userId || userId,
    hostEmail: profile.email || userEmail,
    hostName: profile.name || getUserProfileForUser(userId, userEmail)?.name || profile.collegeName || 'Student Host',
    hostPhone: profile.phone,
    collegeName: profile.collegeName,
    vehicleType: normalizedVehicleType,
    ...(cleanVehicleManufacturer ? { vehicleManufacturer: cleanVehicleManufacturer } : {}),
    ...(cleanVehicleModel ? { vehicleModel: cleanVehicleModel } : {}),
    mileageKmpl: Math.round(mileageNum * 10) / 10,
    fuelPricePerLitre: resolvedFuelPrice,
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
    pricePerSeat: 0,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
  ride.pricePerSeat = calculateHailerTripFare({ ride }).pricePerSeat;

  poolingRides.set(id, ride);
  version++;
  const nowTs = Date.now();
  lastRefresh = nowTs;
  lastRidesRefresh = nowTs;

  if (usesMarketplaceDatabase) {
    const rideRec: MarketplaceRecord = { scope: 'pooling_ride', id, data: ride };
    persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(ride) });
    try {
      await upsertSingleMarketplaceRecord('pooling_ride', id, ride);
    } catch {
      await savePoolingStore();
    }
    setImmediate(writeLocalStore);
  } else {
    writeLocalStore();
  }

  setImmediate(() => {
    void notifyRideAlerts(ride).catch(err => console.error('[Pooling] Ride alerts failed:', err?.message || err));
  });
  return res.json({ success: true, ride });
});

// DELETE /api/pooling/rides/:id
router.delete('/rides/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const rideId = String(req.params.id);
  if (!poolingRides.has(rideId)) {
    await syncPoolingRidesFromDb(true);
  }
  const ride = poolingRides.get(rideId);
  if (!ride || !ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail)) {
    return res.status(404).json({ success: false, message: 'Ride not found.' });
  }
  const hasActiveBookings = Array.from(poolingBookings.values()).some(
    b => b.rideId === rideId && b.status === 'CONFIRMED'
  );
  if (hasActiveBookings && !isPoolingRideExpired(ride)) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete a ride that already has confirmed seat bookings.',
    });
  }

  poolingRides.delete(rideId);
  version++;
  const nowTs = Date.now();
  lastRefresh = nowTs;
  lastRidesRefresh = nowTs;
  if (usesMarketplaceDatabase) {
    persisted.delete(recordKey({ scope: 'pooling_ride', id: rideId }));
    try {
      await deleteSingleMarketplaceRecord('pooling_ride', rideId);
    } catch {
      await savePoolingStore();
    }
    setImmediate(writeLocalStore);
  } else {
    writeLocalStore();
  }
  return res.json({ success: true, message: 'Ride deleted successfully.' });
});

const MAX_ALERTS_PER_USER = 10;
const MAX_EMAILS_PER_ALERT = 3;
/** One booking per person per ride, even when Book is tapped twice at the same moment. */
const seatRequestsInFlight = new Set<string>();

const MAX_HOST_EMAILS_PER_RIDER = 6;
const hostEmailCounts = new Map<string, number>();

const todayInIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const shortPlace = (place: string) => String(place || '').split(',')[0].trim();

/** Tells the host in the background: a notification in the Android app, otherwise an email. Booking and cancelling never wait for it. */
function alertHost(event: 'booked' | 'cancelled' | 'changed', booking: PoolingBooking, ride?: PoolingRide) {
  const hostEmail = (ride?.hostEmail || findPoolingProfile(booking.hostUserId, '')?.email || '').trim();
  // Booking and cancelling over and over must not flood the host.
  const key = `${booking.rideId}:${booking.passengerUserId}`;
  const sent = hostEmailCounts.get(key) || 0;
  if (sent >= MAX_HOST_EMAILS_PER_RIDER) return;
  if (hostEmailCounts.size > 5000) hostEmailCounts.clear();
  hostEmailCounts.set(key, sent + 1);

  const seats = `${booking.seatsBooked} ${booking.seatsBooked === 1 ? 'seat' : 'seats'}`;
  const email = () => sendHostBookingEmail({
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
    seatsLeft: ride?.availableSeats ?? 0,
  });
  void pushToUser({ userId: booking.hostUserId, email: hostEmail }, {
    title: event === 'booked' ? 'New booking on your ride' : event === 'changed' ? 'Seats changed on your ride' : 'Booking cancelled',
    body: `${booking.passengerName || 'A student'} ${event === 'booked' ? 'booked' : event === 'changed' ? 'now has' : 'cancelled'} ${seats}\n${shortPlace(booking.from)} to ${shortPlace(booking.to)}, ${formatTripTime(booking.date, booking.time)}`,
    path: '/pooling/dashboard?tab=bookings',
    tag: `booking-${booking.rideId}-${booking.passengerUserId}`,
  }).then(async pushed => {
    if (pushed) return;
    if (hostEmail) await email();
    else console.warn(`[Pooling] No way to reach the host of ${booking.rideId}`);
  }).catch(err => console.error('[Pooling] Host alert failed:', err?.message || err));
}

/** Tells every student waiting for a trip that this new ride covers: a notification in the Android app, otherwise an email. */
async function notifyRideAlerts(ride: PoolingRide) {
  await refreshPoolingStore();
  const today = todayInIndia();
  const matches: PoolingRideAlert[] = [];
  let changed = false;
  for (const [id, alert] of poolingAlerts) {
    if (alert.date < today) {
      poolingAlerts.delete(id);
      changed = true;
      continue;
    }
    if (
      alert.date !== ride.date ||
      alert.notifiedRideIds.includes(ride.id) ||
      ownsUser(ride.hostUserId, ride.hostEmail, alert.userId, alert.email) ||
      isAccountTerminated(alert.email) ||
      isBlockedBetween({ userId: ride.hostUserId, email: ride.hostEmail }, alert) ||
      matchRideToTrip(ride, alert) === null
    ) continue;
    const notifiedRideIds = [...alert.notifiedRideIds, ride.id];
    if (notifiedRideIds.length >= MAX_EMAILS_PER_ALERT) poolingAlerts.delete(id);
    else poolingAlerts.set(id, { ...alert, notifiedRideIds });
    changed = true;
    matches.push(alert);
  }
  // Saved before sending, so a restart can never email the same student twice about one ride.
  if (changed) {
    lastRefresh = Date.now();
    await savePoolingStore();
  }
  for (const alert of matches) {
    const current = poolingRides.get(ride.id);
    if (!current || current.availableSeats <= 0) return;
    const fare = calculateHailerTripFare({
      ride: current,
      pickupLat: alert.fromLat,
      pickupLng: alert.fromLng,
      dropLat: alert.toLat,
      dropLng: alert.toLng,
    });
    const pushed = await pushToUser(alert, {
      title: 'A ride for your trip is here',
      body: `${shortPlace(alert.from)} to ${shortPlace(alert.to)}, ${formatTripTime(ride.date, ride.time)}\n₹${fare.pricePerSeat} per seat`,
      path: `/pooling/ride/${encodeURIComponent(ride.id)}`,
      tag: `ride-${ride.id}`,
    });
    if (pushed) continue;
    await Promise.race([
      sendRideAlertEmail({
        toEmail: alert.email,
        rideId: ride.id,
        hostName: ride.hostName,
        from: alert.from,
        to: alert.to,
        date: ride.date,
        time: ride.time,
        farePerSeat: fare.pricePerSeat,
        seatsLeft: current.availableSeats,
      }).catch(err => console.error('[Pooling] Ride alert failed:', err?.message || err)),
      new Promise(resolve => setTimeout(resolve, 6000)), // one slow delivery must not hold up the others
    ]);
    await new Promise(resolve => setTimeout(resolve, 600)); // stay under the mail service's rate limit
  }
}

/** When each person last had a chat open, and when they were last emailed about it. */
const chatViewedAt = new Map<string, number>();
const chatEmailedAt = new Map<string, number>();
const CHAT_OPEN_MS = 10_000;
const CHAT_EMAIL_GAP_MS = 30 * 60_000;
const chatViewKey = (threadId: string, person: { userId: string; email?: string }) =>
  `${threadId}|${(person.email || person.userId).trim().toLowerCase()}`;

/** Tells the other person about a new message, unless they are reading the chat right now. */
async function notifyChatPeer(thread: PoolingChatThread, ride: PoolingRide, senderIsHost: boolean, text: string) {
  const peer = chatPeer(thread, ride, senderIsHost);
  if (isAccountTerminated(peer.email)) return;
  const key = chatViewKey(thread.id, peer);
  const now = Date.now();
  const viewedAt = chatViewedAt.get(key) || 0;
  if (now - viewedAt < CHAT_OPEN_MS) return;

  const booking = findConfirmedBookingForChat(ride.id, thread.passengerUserId, thread.passengerEmail);
  const senderName = (senderIsHost ? ride.hostName : booking?.passengerName || thread.passengerName) || 'Your ride partner';
  const path = senderIsHost
    ? `/chat?rideId=${encodeURIComponent(ride.id)}`
    : `/pooling/dashboard?tab=chat&rideId=${encodeURIComponent(ride.id)}&participantId=${encodeURIComponent(thread.passengerUserId)}`;
  if (await pushToUser(peer, { title: senderName, body: text.slice(0, 160), path, tag: `chat-${thread.id}` })) return;

  // One email covers a run of messages: the next waits until they open the chat, or half an hour.
  const emailedAt = chatEmailedAt.get(key) || 0;
  if (!peer.email || (viewedAt <= emailedAt && now - emailedAt < CHAT_EMAIL_GAP_MS)) return;
  if (chatEmailedAt.size > 5000) chatEmailedAt.clear();
  chatEmailedAt.set(key, now);
  await sendChatMessageEmail({
    toEmail: peer.email, senderName, text, from: ride.from, to: ride.to, date: ride.date, time: ride.time, path,
  });
}

// GET /api/pooling/push/key: the public key the Android app needs to receive notifications
router.get('/push/key', authenticateDealerUser, async (req: Request, res: Response) => {
  if (!getUserContext(req).userEmail) return res.status(401).json({ success: false, message: 'Sign in required.' });
  try {
    return res.json({ success: true, key: await getPushPublicKey() });
  } catch {
    return res.status(503).json({ success: false, message: 'Notifications are not available right now.' });
  }
});

// POST /api/pooling/push/subscribe
router.post('/push/subscribe', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userEmail) return res.status(401).json({ success: false, message: 'Sign in required.' });
  try {
    if (!(await savePushSubscription(userId, userEmail, req.body?.subscription))) {
      return res.status(400).json({ success: false, message: 'This phone cannot receive notifications.' });
    }
    return res.json({ success: true });
  } catch {
    return res.status(503).json({ success: false, message: 'Could not turn on notifications. Please try again.' });
  }
});

// POST /api/pooling/push/unsubscribe: works after signing out, because only that phone knows its own address
router.post('/push/unsubscribe', async (req: Request, res: Response) => {
  const endpoint = String(req.body?.endpoint || '').slice(0, 1000);
  if (endpoint) await removePushSubscription(endpoint).catch(() => {});
  return res.json({ success: true });
});

const toOwnAlert = ({ id, from, to, date }: PoolingRideAlert) => ({ id, from, to, date });

// GET /api/pooling/alerts
router.get('/alerts', authenticateDealerUser, (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userEmail) return res.status(401).json({ success: false, message: 'Sign in required.' });
  const today = todayInIndia();
  const alerts = Array.from(poolingAlerts.values())
    .filter(alert => alert.date >= today && ownsUser(alert.userId, alert.email, userId, userEmail))
    .map(toOwnAlert);
  return res.json({ success: true, alerts });
});

// POST /api/pooling/alerts: email me when someone posts a ride for this trip
router.post('/alerts', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userEmail) return res.status(401).json({ success: false, message: 'Sign in to get ride alerts.' });
  const from = String(req.body?.from || '').trim().slice(0, 200);
  const to = String(req.body?.to || '').trim().slice(0, 200);
  const date = String(req.body?.date || '').slice(0, 10);
  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date < todayInIndia()) {
    return res.status(400).json({ success: false, message: 'Choose where from, where to and a date from today.' });
  }
  const mine = Array.from(poolingAlerts.values())
    .filter(alert => alert.date >= todayInIndia() && ownsUser(alert.userId, alert.email, userId, userEmail));
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const existing = mine.find(alert => alert.date === date && same(alert.from, from) && same(alert.to, to));
  if (existing) return res.json({ success: true, alert: toOwnAlert(existing) });
  if (mine.length >= MAX_ALERTS_PER_USER) {
    return res.status(409).json({ success: false, message: `You can have up to ${MAX_ALERTS_PER_USER} ride alerts. Turn one off first.` });
  }

  let fromLat = parseCoordinate(req.body?.fromLat, 90);
  let fromLng = parseCoordinate(req.body?.fromLng, 180);
  let toLat = parseCoordinate(req.body?.toLat, 90);
  let toLng = parseCoordinate(req.body?.toLng, 180);
  const [foundFrom, foundTo] = await Promise.all([
    fromLat === undefined || fromLng === undefined ? resolvePlaceCoords(from) : null,
    toLat === undefined || toLng === undefined ? resolvePlaceCoords(to) : null,
  ]);
  if (foundFrom) ({ lat: fromLat, lng: fromLng } = foundFrom);
  if (foundTo) ({ lat: toLat, lng: toLng } = foundTo);

  const alert: PoolingRideAlert = {
    id: `alert-${randomUUID()}`,
    userId: userId || userEmail,
    email: userEmail,
    from,
    to,
    ...(fromLat !== undefined && fromLng !== undefined ? { fromLat, fromLng } : {}),
    ...(toLat !== undefined && toLng !== undefined ? { toLat, toLng } : {}),
    date,
    notifiedRideIds: [],
    createdAt: new Date().toISOString(),
  };
  poolingAlerts.set(alert.id, alert);
  lastRefresh = Date.now();
  try {
    await savePoolingStore();
  } catch {
    poolingAlerts.delete(alert.id);
    return res.status(503).json({ success: false, message: 'Could not save your alert. Please try again.' });
  }
  return res.json({ success: true, alert: toOwnAlert(alert) });
});

// DELETE /api/pooling/alerts/:id
router.delete('/alerts/:id', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  const alert = poolingAlerts.get(String(req.params.id));
  if (!alert || !ownsUser(alert.userId, alert.email, userId, userEmail)) {
    return res.status(404).json({ success: false, message: 'Alert not found.' });
  }
  poolingAlerts.delete(alert.id);
  lastRefresh = Date.now();
  try {
    await savePoolingStore();
  } catch {
    poolingAlerts.set(alert.id, alert);
    return res.status(503).json({ success: false, message: 'Could not turn off your alert. Please try again.' });
  }
  return res.json({ success: true });
});

// GET /api/pooling/rides/search
router.get('/rides/search', async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  await syncPoolingRidesFromDb(req.query.refresh === '1');
  pruneExpiredUnbookedRides();
  const {
    from = '',
    to = '',
    date = '',
    fromLat,
    fromLng,
    toLat,
    toLng,
    radiusKm: radiusKmRaw,
  } = req.query;

  const qFrom = String(from).trim();
  const qTo = String(to).trim();
  const qDate = String(date).slice(0, 10).trim();
  const radiusNum = Number(radiusKmRaw);
  const radiusKm = Number.isFinite(radiusNum) && radiusNum >= 1 && radiusNum <= 50 ? radiusNum : DEFAULT_POOL_RADIUS_KM;

  let parsedFromLat = fromLat !== undefined && fromLat !== '' ? Number(fromLat) : undefined;
  let parsedFromLng = fromLng !== undefined && fromLng !== '' ? Number(fromLng) : undefined;
  let parsedToLat = toLat !== undefined && toLat !== '' ? Number(toLat) : undefined;
  let parsedToLng = toLng !== undefined && toLng !== '' ? Number(toLng) : undefined;

  if (
    (qFrom && (!Number.isFinite(parsedFromLat) || !Number.isFinite(parsedFromLng))) ||
    (qTo && (!Number.isFinite(parsedToLat) || !Number.isFinite(parsedToLng)))
  ) {
    const geoRace = (place: string) =>
      Promise.race([
        resolvePlaceCoords(place),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 150)),
      ]);
    const [geoFrom, geoTo] = await Promise.all([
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
    if (ride.status !== 'ACTIVE' || ride.availableSeats <= 0) return false;
    if (isPoolingRideExpired(ride, nowMs)) return false;
    if (qDate && ride.date !== qDate) return false;
    return true;
  });

  // Never block search responses waiting on external geocoders for stored rides missing coords; backfill asynchronously
  const ridesMissingCoords = candidates.filter(
    ride =>
      (qFrom && (!Number.isFinite(ride.fromLat) || !Number.isFinite(ride.fromLng))) ||
      (qTo && (!Number.isFinite(ride.toLat) || !Number.isFinite(ride.toLng)))
  );
  if (ridesMissingCoords.length > 0) {
    void Promise.all(
      ridesMissingCoords.slice(0, 6).map(async (ride) => {
        if (qFrom && (!Number.isFinite(ride.fromLat) || !Number.isFinite(ride.fromLng))) {
          const gf = await resolvePlaceCoords(ride.from);
          if (gf) {
            ride.fromLat = gf.lat;
            ride.fromLng = gf.lng;
          }
        }
        if (qTo && (!Number.isFinite(ride.toLat) || !Number.isFinite(ride.toLng))) {
          const gt = await resolvePlaceCoords(ride.to);
          if (gt) {
            ride.toLat = gt.lat;
            ride.toLng = gt.lng;
          }
        }
      })
    );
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
    .filter((entry): entry is { ride: PoolingRide; totalDistanceKm: number } => entry !== null)
    .sort(
      (a, b) =>
        a.totalDistanceKm - b.totalDistanceKm ||
        a.ride.date.localeCompare(b.ride.date) ||
        new Date(b.ride.createdAt).getTime() - new Date(a.ride.createdAt).getTime()
    )
    .map(entry => {
      const r = entry.ride;
      const fareCalc = calculateHailerTripFare({
        ride: r,
        pickupLat: parsedFromLat,
        pickupLng: parsedFromLng,
        dropLat: parsedToLat,
        dropLng: parsedToLng,
      });
      return {
        ...toPublicRide(r),
        pricePerSeat: fareCalc.pricePerSeat,
        mileageKmpl: fareCalc.mileageKmpl,
        fuelPricePerLitre: fareCalc.fuelPricePerLitre,
      };
    });

  return res.json({ success: true, rides });
});

// GET /api/pooling/rides/:id (Public share lookup by QR / link)
router.get('/rides/:id', async (req: Request, res: Response) => {
  const rideId = String(req.params.id || '').trim();
  if (!rideId) {
    return res.status(400).json({ success: false, message: 'Ride ID is required.' });
  }
  pruneExpiredUnbookedRides();
  let ride = poolingRides.get(rideId);
  if (!ride) {
    await syncPoolingRidesFromDb(true);
    ride = poolingRides.get(rideId);
  }
  if (!ride || ride.status !== 'ACTIVE' || isPoolingRideExpired(ride)) {
    return res.status(404).json({ success: false, message: 'Pooling ride not found or has departed.' });
  }
  return res.json({
    success: true,
    ride: {
      ...toPublicRide(ride),
      pricePerSeat: calculateHailerTripFare({ ride }).pricePerSeat,
    },
  });
});

// POST /api/pooling/rides/:id/book
router.post('/rides/:id/book', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in to book a pooling seat.' });
  }
  const rideId = String(req.params.id);
  const rawSeats = req.body?.seats === undefined ? 1 : Number(req.body.seats);
  if (!Number.isInteger(rawSeats) || rawSeats < 1 || rawSeats > 6) {
    return res.status(400).json({ success: false, message: 'Seats requested must be a whole number between 1 and 6.' });
  }
  const seatsRequested = rawSeats;
  if (lastRefresh === 0) await refreshPoolingStore(true); // blocks must be loaded before a seat is given
  const passengerName = String(req.body?.passengerName || userEmail?.split('@')[0] || 'Student').trim();
  const bodyPassengerPhone = String(req.body?.passengerPhone || '').trim();
  const passengerPhone = bodyPassengerPhone || (await resolveUserPhone(userId, userEmail, ''));
  const bodyUniEmail = String(req.body?.passengerUniversityEmail || '').trim().toLowerCase();
  if (bodyUniEmail && !isValidEmailFormat(bodyUniEmail)) {
    return res.status(400).json({ success: false, message: 'Enter university mail id.' });
  }
  const existingStudent = resolveUserStudentDetails(userId, userEmail);
  const passengerUniversityEmail =
    (isValidEmailFormat(bodyUniEmail) ? bodyUniEmail : '') ||
    existingStudent.universityEmail ||
    resolveUserUniversityEmail(userId, userEmail, '');
  const passengerCollegeName =
    String(req.body?.passengerCollegeName || '').trim() || existingStudent.collegeName;
  const passengerCollegeIdFrontUrl =
    String(req.body?.passengerCollegeIdFrontUrl || '').trim() || existingStudent.collegeIdFrontUrl;
  const passengerCollegeIdBackUrl =
    String(req.body?.passengerCollegeIdBackUrl || '').trim() || existingStudent.collegeIdBackUrl;

  if (!passengerUniversityEmail) {
    return res.status(400).json({ success: false, message: 'Enter university mail id.' });
  }
  if (!passengerCollegeName || !passengerCollegeIdFrontUrl || !passengerCollegeIdBackUrl) {
    return res.status(400).json({
      success: false,
      message: 'College name and College ID card (front & back) are required.',
    });
  }
  const pickupLocation = String(req.body?.pickupLocation || '').trim();
  const pickupLat = parseCoordinate(req.body?.pickupLat, 90);
  const pickupLng = parseCoordinate(req.body?.pickupLng, 180);
  const dropLocation = String(req.body?.dropLocation || '').trim();
  const dropLat = parseCoordinate(req.body?.dropLat, 90);
  const dropLng = parseCoordinate(req.body?.dropLng, 180);
  const reserving = `${rideId}:${userId || userEmail}`;
  if (seatRequestsInFlight.has(reserving)) {
    return res.status(409).json({ success: false, message: 'Your booking is already going through.' });
  }
  const bookingId = `pbook-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const bookingReference = `ABP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const decide = (currentRide: PoolingRide | undefined) => {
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
    for (const other of poolingBookings.values()) {
      if (other.rideId === rideId && other.status === 'CONFIRMED' && ownsUser(other.passengerUserId, other.passengerEmail, userId, userEmail)) {
        return { error: 'You already have a seat on this ride. Open the ride to change your seats.' };
      }
    }
    if (currentRide.availableSeats < seatsRequested) {
      return { error: `Only ${currentRide.availableSeats} seat(s) left on this ride.` };
    }
    const updatedRide: PoolingRide = {
      ...currentRide,
      availableSeats: currentRide.availableSeats - seatsRequested,
      pricePerSeat: calculateHailerTripFare({ ride: currentRide }).pricePerSeat,
      updatedAt: new Date().toISOString(),
    };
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
    const booking: PoolingBooking = {
      id: bookingId,
      bookingReference,
      rideId: currentRide.id,
      hostUserId: currentRide.hostUserId,
      hostName: currentRide.hostName,
      hostPhone: hostProfile?.phone || currentRide.hostPhone,
      ...(hostProfile?.upiId ? { hostUpiId: hostProfile.upiId } : {}),
      passengerUserId: userId || userEmail,
      passengerName,
      passengerEmail: userEmail,
      ...(passengerUniversityEmail ? { passengerUniversityEmail } : {}),
      ...(passengerCollegeName ? { passengerCollegeName } : {}),
      ...(passengerCollegeIdFrontUrl ? { passengerCollegeIdFrontUrl } : {}),
      ...(passengerCollegeIdBackUrl ? { passengerCollegeIdBackUrl } : {}),
      passengerPhone,
      seatsBooked: seatsRequested,
      pricePerSeat: fareCalc.pricePerSeat,
      totalAmount: seatsRequested * fareCalc.pricePerSeat,
      ...(fareCalc.distanceKm !== undefined ? { distanceKm: fareCalc.distanceKm } : {}),
      from: currentRide.from,
      to: currentRide.to,
      date: currentRide.date,
      time: currentRide.time,
      collegeName: currentRide.collegeName,
      vehicleType: currentRide.vehicleType,
      ...(currentRide.vehicleManufacturer ? { vehicleManufacturer: currentRide.vehicleManufacturer } : {}),
      ...(currentRide.vehicleModel ? { vehicleModel: currentRide.vehicleModel } : {}),
      ...(currentRide.rcNumber ? { rcNumber: currentRide.rcNumber } : {}),
      ...(currentRide.fromLat !== undefined ? { fromLat: currentRide.fromLat } : {}),
      ...(currentRide.fromLng !== undefined ? { fromLng: currentRide.fromLng } : {}),
      ...(currentRide.toLat !== undefined ? { toLat: currentRide.toLat } : {}),
      ...(currentRide.toLng !== undefined ? { toLng: currentRide.toLng } : {}),
      ...(pickupLocation ? { pickupLocation } : {}),
      ...(pickupLat !== undefined ? { pickupLat } : {}),
      ...(pickupLng !== undefined ? { pickupLng } : {}),
      ...(dropLocation ? { dropLocation } : {}),
      ...(dropLat !== undefined ? { dropLat } : {}),
      ...(dropLng !== undefined ? { dropLng } : {}),
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };
    return { ride: updatedRide, booking };
  };

  seatRequestsInFlight.add(reserving);
  try {
    const result = usesMarketplaceDatabase
      ? await reservePoolingRideSeats<PoolingRide, PoolingBooking>(rideId, bookingId, decide)
      : decide(poolingRides.get(rideId));

    if (result.error || !result.ride || !result.booking) {
      return res.status(409).json({ success: false, message: result.error || 'Could not complete seat booking.' });
    }

    poolingRides.set(rideId, result.ride);
    poolingBookings.set(result.booking.id, result.booking);
    version++;
    lastRidesRefresh = Date.now();
    if (usesMarketplaceDatabase) {
      const rideRec = { scope: 'pooling_ride' as const, id: rideId, data: result.ride };
      const bookRec = { scope: 'pooling_booking' as const, id: result.booking.id, data: result.booking };
      persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(result.ride) });
      persisted.set(recordKey(bookRec), { record: bookRec, json: JSON.stringify(result.booking) });
    }
    const { booking: newBooking, ride: bookedRide } = result;
    // Return immediately after atomic seat lock + DB commit; run profile/cache sync asynchronously
    setImmediate(() => {
      alertHost('booked', newBooking, bookedRide);
      // This student has a ride now, so stop waiting for others on that day.
      for (const [id, alert] of poolingAlerts) {
        if (alert.date === newBooking.date && ownsUser(alert.userId, alert.email, userId, userEmail)) poolingAlerts.delete(id);
      }
      if (bodyPassengerPhone) {
        void syncUserPhoneAcrossPooling(userId, userEmail, bodyPassengerPhone).catch(() => {});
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
        saveUserToStore(
          userId || userEmail,
          userEmail,
          passengerName,
          bodyPassengerPhone || undefined,
          passengerUniversityEmail || undefined
        );
      }
      void savePoolingStore().catch(() => {});
    });

    return res.json({ success: true, booking: result.booking, ride: toPublicRide(result.ride) });
  } catch (err: any) {
    return res.status(503).json({ success: false, message: err?.message || 'Could not reserve seat. Please try again.' });
  } finally {
    seatRequestsInFlight.delete(reserving);
  }
});

function findConfirmedBookingForChat(
  rideId: string,
  passengerUserId?: string,
  passengerEmail?: string
): PoolingBooking | undefined {
  return Array.from(poolingBookings.values()).find(b => {
    if (b.rideId !== rideId || b.status !== 'CONFIRMED') return false;
    if (!passengerUserId && !passengerEmail) return true;
    return ownsUser(b.passengerUserId, b.passengerEmail, passengerUserId || '', passengerEmail || '');
  });
}

function buildPoolingChatThread(
  id: string,
  ride: PoolingRide,
  passengerUserId: string,
  passengerEmail: string,
  passengerName: string
): PoolingChatThread {
  return {
    id,
    rideId: ride.id,
    rideFrom: ride.from,
    rideTo: ride.to,
    rideDate: ride.date,
    rideTime: ride.time,
    vehicleType: ride.vehicleType,
    ...(ride.rcNumber ? { rcNumber: ride.rcNumber } : {}),
    pricePerSeat: ride.pricePerSeat,
    hostUserId: ride.hostUserId,
    hostName: ride.hostName,
    hostCollege: ride.collegeName,
    passengerUserId,
    passengerEmail,
    passengerName,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

// GET /api/pooling/bookings (Host view)
router.get('/bookings', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const myRideIds = new Set(
    Array.from(poolingRides.values())
      .filter(r => ownsUser(r.hostUserId, r.hostEmail, userId, userEmail))
      .map(r => r.id)
  );
  const filtered = Array.from(poolingBookings.values())
    .filter(b => myRideIds.has(b.rideId) || b.hostUserId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const bookings = await Promise.all(
    filtered.map(async (b) => {
      const ride = poolingRides.get(b.rideId);
      const passengerPhone = await resolveUserPhone(b.passengerUserId, b.passengerEmail, b.passengerPhone, b.passengerName);
      return {
        ...toHostBooking(b),
        ...(passengerPhone ? { passengerPhone } : {}),
        ...(!b.rcNumber && ride?.rcNumber ? { rcNumber: ride.rcNumber } : {}),
        ...(!b.vehicleManufacturer && ride?.vehicleManufacturer ? { vehicleManufacturer: ride.vehicleManufacturer } : {}),
        ...(!b.vehicleModel && ride?.vehicleModel ? { vehicleModel: ride.vehicleModel } : {}),
      };
    })
  );

  return res.json({ success: true, bookings });
});

// GET /api/pooling/customer-bookings (Passenger view)
router.get('/customer-bookings', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const filtered = Array.from(poolingBookings.values())
    .filter(b => ownsUser(b.passengerUserId, b.passengerEmail, userId, userEmail))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const bookings = await Promise.all(
    filtered.map(async (b) => {
      const ride = poolingRides.get(b.rideId);
      const hp = findPoolingProfile(b.hostUserId, ride?.hostEmail || '');
      const hostPhone = await resolveUserPhone(
        b.hostUserId,
        ride?.hostEmail || hp?.email || '',
        b.hostPhone || ride?.hostPhone || hp?.phone,
        b.hostName || ride?.hostName
      );
      const endsAt = poolingRideEndMs(b);
      return {
        ...b,
        ...(endsAt ? { endsAt } : {}),
        ...(hostPhone ? { hostPhone } : {}),
        ...(!b.hostUpiId && hp?.upiId ? { hostUpiId: hp.upiId } : {}),
        ...(!b.rcNumber && ride?.rcNumber ? { rcNumber: ride.rcNumber } : {}),
        ...(!b.vehicleManufacturer && ride?.vehicleManufacturer ? { vehicleManufacturer: ride.vehicleManufacturer } : {}),
        ...(!b.vehicleModel && ride?.vehicleModel ? { vehicleModel: ride.vehicleModel } : {}),
      };
    })
  );

  return res.json({ success: true, bookings });
});

// POST /api/pooling/bookings/:id/cancel (Passenger cancels within 1 hour of booking)
router.post('/bookings/:id/cancel', authenticateDealerUser, async (req: Request, res: Response) => {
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

  const decide = (booking: PoolingBooking | undefined, ride: PoolingRide | undefined) => {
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

    const updatedBooking: PoolingBooking = {
      ...booking,
      status: 'CANCELLED',
      cancelledAt: nowIso,
    };
    const updatedRide: PoolingRide | undefined = ride
      ? {
          ...ride,
          availableSeats: Math.min(ride.totalSeats, ride.availableSeats + booking.seatsBooked),
          updatedAt: nowIso,
        }
      : undefined;

    return { booking: updatedBooking, ride: updatedRide };
  };

  try {
    const knownRideId = poolingBookings.get(bookingId)?.rideId;
    const result = usesMarketplaceDatabase
      ? await cancelPoolingBookingRecord<PoolingBooking, PoolingRide>(bookingId, knownRideId, decide)
      : (() => {
          const b = poolingBookings.get(bookingId);
          return decide(b, b ? poolingRides.get(b.rideId) : undefined);
        })();

    if (result.error || !result.booking) {
      return res.status(result.status || 409).json({
        success: false,
        message: result.error || 'Could not cancel booking.',
      });
    }

    poolingBookings.set(bookingId, result.booking);
    if (result.ride) {
      poolingRides.set(result.ride.id, result.ride);
    }
    version++;
    const ts = Date.now();
    lastRefresh = ts;
    lastRidesRefresh = ts;

    if (usesMarketplaceDatabase) {
      const bookRec: MarketplaceRecord = { scope: 'pooling_booking', id: bookingId, data: result.booking };
      persisted.set(recordKey(bookRec), { record: bookRec, json: JSON.stringify(result.booking) });
      if (result.ride) {
        const rideRec: MarketplaceRecord = { scope: 'pooling_ride', id: result.ride.id, data: result.ride };
        persisted.set(recordKey(rideRec), { record: rideRec, json: JSON.stringify(result.ride) });
      }
      setImmediate(writeLocalStore);
    } else {
      writeLocalStore();
    }

    alertHost('cancelled', result.booking, result.ride);
    return res.json({
      success: true,
      booking: result.booking,
      ...(result.ride ? { ride: toPublicRide(result.ride) } : {}),
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      message: err?.message || 'Could not cancel booking. Please try again.',
    });
  }
});

const MAX_SEATS_PER_BOOKING = 6;

// POST /api/pooling/bookings/:id/seats (Passenger takes more or fewer seats on a ride they already booked)
router.post('/bookings/:id/seats', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in to change your seats.' });
  }
  const seats = req.body?.seats;
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS_PER_BOOKING) {
    return res.status(400).json({ success: false, message: `Choose between 1 and ${MAX_SEATS_PER_BOOKING} seats.` });
  }
  const bookingId = String(req.params.id || '').trim();
  if (lastRefresh === 0) await refreshPoolingStore(true); // blocks must be loaded before a seat is given
  let before = seats;

  const decide = (booking: PoolingBooking | undefined, ride: PoolingRide | undefined): {
    booking?: PoolingBooking; ride?: PoolingRide; status?: number; error?: string;
  } => {
    if (!booking || !ownsUser(booking.passengerUserId, booking.passengerEmail, userId, userEmail)) {
      return { status: 404, error: 'This booking is no longer available.' };
    }
    if (booking.status === 'CANCELLED') return { status: 409, error: 'This booking has been cancelled.' };
    if (!ride || ride.status !== 'ACTIVE') return { status: 409, error: 'This ride is no longer available.' };
    if (isPoolingRideExpired(ride)) return { status: 409, error: 'This ride has already departed.' };
    before = booking.seatsBooked;
    const extra = seats - booking.seatsBooked;
    if (extra > 0) {
      if (isBlockedBetween({ userId, email: userEmail }, { userId: ride.hostUserId, email: ride.hostEmail })) {
        return { status: 409, error: 'You cannot add seats on this ride.' };
      }
      if (ride.availableSeats < extra) {
        return {
          status: 409,
          error: ride.availableSeats > 0
            ? `Only ${ride.availableSeats} more ${ride.availableSeats === 1 ? 'seat is' : 'seats are'} left on this ride.`
            : 'No more seats are left on this ride.',
        };
      }
    }
    // Giving seats back follows the same rule as cancelling.
    if (extra < 0 && !(Date.now() - Date.parse(booking.createdAt) <= POOLING_CANCEL_WINDOW_MS)) {
      return { status: 403, error: 'Seats can only be reduced within 1 hour of booking.' };
    }
    return {
      booking: { ...booking, seatsBooked: seats, totalAmount: seats * booking.pricePerSeat },
      ride: {
        ...ride,
        availableSeats: Math.max(0, Math.min(ride.totalSeats, ride.availableSeats - extra)),
        updatedAt: new Date().toISOString(),
      },
    };
  };

  try {
    const known = poolingBookings.get(bookingId);
    const result = usesMarketplaceDatabase
      ? await cancelPoolingBookingRecord<PoolingBooking, PoolingRide>(bookingId, known?.rideId, decide)
      : decide(known, known && poolingRides.get(known.rideId));
    const { booking, ride } = result as ReturnType<typeof decide>;
    if (!booking || !ride) {
      return res.status(result.status || 409).json({ success: false, message: result.error || 'Could not change your seats.' });
    }

    poolingBookings.set(booking.id, booking);
    poolingRides.set(ride.id, ride);
    version++;
    lastRefresh = lastRidesRefresh = Date.now();
    if (usesMarketplaceDatabase) {
      const saved: MarketplaceRecord[] = [
        { scope: 'pooling_booking', id: booking.id, data: booking },
        { scope: 'pooling_ride', id: ride.id, data: ride },
      ];
      for (const record of saved) persisted.set(recordKey(record), { record, json: JSON.stringify(record.data) });
    }
    setImmediate(writeLocalStore);
    if (seats !== before) alertHost('changed', booking, ride);
    const endsAt = poolingRideEndMs(booking);
    return res.json({ success: true, booking: { ...booking, ...(endsAt ? { endsAt } : {}) }, ride: toPublicRide(ride) });
  } catch (err: any) {
    console.error('[Pooling] Seat change failed:', err?.message || err);
    return res.status(503).json({ success: false, message: 'Could not change your seats. Please try again.' });
  }
});

// POST /api/pooling/bookings/:id/rate (Passenger rates the host once, or says the ride never happened)
router.post('/bookings/:id/rate', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in to rate a ride.' });
  }
  const skipped = req.body?.skipped === true;
  const rating = req.body?.rating;
  if (!skipped && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    return res.status(400).json({ success: false, message: 'Choose a rating from 1 to 5.' });
  }
  const bookingId = String(req.params.id || '').trim();
  if (!poolingBookings.has(bookingId)) await refreshPoolingStore(true);
  const booking = poolingBookings.get(bookingId);
  if (!booking || !ownsUser(booking.passengerUserId, booking.passengerEmail, userId, userEmail)) {
    return res.status(404).json({ success: false, message: 'This booking is no longer available.' });
  }
  if (booking.status === 'CANCELLED') {
    return res.status(409).json({ success: false, message: 'A cancelled booking cannot be rated.' });
  }
  if (booking.rated) {
    return res.status(409).json({ success: false, code: 'ALREADY_RATED', rating: booking.rating, message: 'You have already rated this ride.' });
  }
  const endsAt = poolingRideEndMs(booking);
  if (endsAt === null || Date.now() < endsAt) {
    return res.status(409).json({ success: false, code: 'NOT_ENDED', message: 'You can rate this ride once it ends.' });
  }

  if (skipped) {
    poolingBookings.set(bookingId, { ...booking, ratingSkipped: true });
  } else {
    const { ratingSkipped: _skipped, ...rest } = booking;
    const hostEmail = poolingRides.get(booking.rideId)?.hostEmail || findPoolingProfile(booking.hostUserId, '')?.email;
    poolingBookings.set(bookingId, { ...rest, rated: true, rating });
    // Older versions allowed two bookings on one ride. One passenger still gets one rating.
    for (const [id, other] of poolingBookings) {
      if (id !== bookingId && other.rideId === booking.rideId && other.status === 'CONFIRMED' && !other.rated &&
        ownsUser(other.passengerUserId, other.passengerEmail, userId, userEmail)) {
        poolingBookings.set(id, { ...other, rated: true, rating });
      }
    }
    poolingRatings.set(bookingId, {
      id: bookingId,
      hostUserId: booking.hostUserId,
      ...(hostEmail ? { hostEmail } : {}),
      rating,
      createdAt: new Date().toISOString(),
    });
  }
  if (await saveSafetyChange(res)) res.json({ success: true, booking: poolingBookings.get(bookingId) });
});

// GET /api/pooling/chats (Only booked rides for current user — host or passenger)
router.get('/chats', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }

  const threads = Array.from(poolingChats.values())
    .filter(t => {
      const ride = poolingRides.get(t.rideId);
      const isHost = ownsUser(t.hostUserId, ride?.hostEmail, userId, userEmail);
      const isPassenger = ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail);
      if (!isHost && !isPassenger) return false;
      return Boolean(findConfirmedBookingForChat(t.rideId, t.passengerUserId, t.passengerEmail));
    })
    .map(t => {
      if (t.rcNumber) return t;
      const ride = poolingRides.get(t.rideId);
      return ride?.rcNumber ? { ...t, rcNumber: ride.rcNumber } : t;
    })
    .map(t => {
      const ride = poolingRides.get(t.rideId);
      if (!ride) return t;
      const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
      return findBlock({ userId, email: userEmail }, chatPeer(t, ride, isHost)) ? { ...t, blockedByMe: true } : t;
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const openThreadId = String(req.query.open || '');
  if (openThreadId && threads.some(t => t.id === openThreadId)) {
    if (chatViewedAt.size > 5000) chatViewedAt.clear();
    chatViewedAt.set(chatViewKey(openThreadId, { userId, email: userEmail }), Date.now());
  }

  return res.json({ success: true, threads });
});

// GET /api/pooling/chats/:rideId (Open or initialize thread strictly for a confirmed booked ride)
router.get('/chats/:rideId', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const rideId = String(req.params.rideId);
  let ride = poolingRides.get(rideId);
  if (!ride) {
    await refreshPoolingStore();
    ride = poolingRides.get(rideId);
  }
  if (!ride) {
    return res.status(404).json({ success: false, message: 'Ride not found.' });
  }

  const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
  const participantIdParam = String(req.query.participantId || '').trim();

  let thread: PoolingChatThread | undefined;
  if (isHost) {
    const bookingMatch = participantIdParam
      ? findConfirmedBookingForChat(rideId, participantIdParam, participantIdParam)
      : findConfirmedBookingForChat(rideId);
    if (!bookingMatch) {
      return res.status(403).json({ success: false, message: 'Chat is only available for booked rides.' });
    }
    const targetPassengerId = bookingMatch.passengerUserId || participantIdParam;
    thread = Array.from(poolingChats.values()).find(
      t =>
        t.rideId === rideId &&
        ownsUser(t.passengerUserId, t.passengerEmail, targetPassengerId, bookingMatch.passengerEmail || '')
    );
    if (!thread) {
      thread = buildPoolingChatThread(
        `chat:${rideId}:${targetPassengerId}`,
        ride,
        targetPassengerId,
        bookingMatch.passengerEmail || '',
        bookingMatch.passengerName || 'Student'
      );
      poolingChats.set(thread.id, thread);
      lastRefresh = Date.now();
      await savePoolingStore();
    }
  } else {
    const bookingMatch = findConfirmedBookingForChat(rideId, userId, userEmail);
    if (!bookingMatch) {
      return res.status(403).json({ success: false, message: 'Book a seat on this ride to chat with the rider.' });
    }
    const passengerKey = bookingMatch.passengerUserId || userId || userEmail;
    const threadId = `chat:${rideId}:${passengerKey}`;
    thread =
      poolingChats.get(threadId) ||
      Array.from(poolingChats.values()).find(
        t => t.rideId === rideId && ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail)
      );
    if (!thread) {
      thread = buildPoolingChatThread(
        threadId,
        ride,
        passengerKey,
        bookingMatch.passengerEmail || userEmail,
        String(req.query.name || bookingMatch.passengerName || userEmail?.split('@')[0] || 'Student').trim()
      );
      poolingChats.set(thread.id, thread);
      lastRefresh = Date.now();
      await savePoolingStore();
    }
  }

  return res.json({ success: true, thread: thread || null });
});

/** Finds the chat for a booked ride, or starts it. Only the host and riders with a confirmed booking get one. */
function openChatFor(
  ride: PoolingRide,
  userId: string,
  userEmail: string,
  body: any
): { error: string } | { thread: PoolingChatThread; isHost: boolean; senderName: string } {
  const rideId = ride.id;
  const isHost = ownsUser(ride.hostUserId, ride.hostEmail, userId, userEmail);
  const participantId = String(body?.participantId || '').trim();
  const threadIdQuery = String(body?.threadId || '').trim();
  const senderName = String(body?.senderName || (isHost ? ride.hostName : (userEmail?.split('@')[0] || 'Student'))).trim();

  let thread: PoolingChatThread | undefined;
  if (isHost) {
    if (threadIdQuery && poolingChats.has(threadIdQuery)) {
      const candidate = poolingChats.get(threadIdQuery);
      if (
        candidate &&
        candidate.rideId === rideId &&
        findConfirmedBookingForChat(rideId, candidate.passengerUserId, candidate.passengerEmail)
      ) {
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
      thread = Array.from(poolingChats.values()).find(
        t =>
          t.rideId === rideId &&
          ownsUser(t.passengerUserId, t.passengerEmail, targetPassengerId, bookingMatch.passengerEmail || '')
      );
      if (!thread) {
        thread = buildPoolingChatThread(
          `chat:${rideId}:${targetPassengerId}`,
          ride,
          targetPassengerId,
          bookingMatch.passengerEmail || '',
          bookingMatch.passengerName || 'Student'
        );
      }
    }
  } else {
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
      Array.from(poolingChats.values()).find(
        t => t.rideId === rideId && ownsUser(t.passengerUserId, t.passengerEmail, userId, userEmail)
      );
    if (!thread) {
      thread = buildPoolingChatThread(
        id,
        ride,
        passengerKey,
        bookingMatch.passengerEmail || userEmail,
        senderName
      );
    }
  }

  return { thread, isHost, senderName };
}

const chatPeer = (thread: PoolingChatThread, ride: PoolingRide, isHost: boolean) =>
  isHost
    ? { userId: thread.passengerUserId, email: thread.passengerEmail, name: thread.passengerName }
    : { userId: ride.hostUserId, email: ride.hostEmail, name: ride.hostName };

// POST /api/pooling/chats/:rideId/messages
router.post('/chats/:rideId/messages', authenticateDealerUser, async (req: Request, res: Response) => {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    return res.status(401).json({ success: false, message: 'Sign in required.' });
  }
  const rideId = String(req.params.rideId);
  let ride = poolingRides.get(rideId);
  if (!ride) {
    await refreshPoolingStore();
    ride = poolingRides.get(rideId);
  }
  if (!ride) {
    return res.status(404).json({ success: false, message: 'Ride not found.' });
  }

  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) {
    return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
  }

  const opened = openChatFor(ride, userId, userEmail, req.body);
  if ('error' in opened) return res.status(403).json({ success: false, message: opened.error });
  const { thread, isHost, senderName } = opened;
  if (isBlockedBetween({ userId, email: userEmail }, chatPeer(thread, ride, isHost))) {
    return res.status(403).json({ success: false, message: 'You can no longer message this person.' });
  }

  const msg: PoolingChatMessage = {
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
  await savePoolingStore();
  void notifyChatPeer(thread, ride, isHost, text)
    .catch(err => console.error('[Pooling] Chat alert failed:', err?.message || err));

  return res.json({ success: true, message: msg, thread });
});

async function blockPeer(me: PoolingPerson, peer: PoolingPerson) {
  if (findBlock(me, peer)) return;
  const block: PoolingBlock = {
    id: `block-${randomUUID()}`,
    blockerUserId: me.userId,
    ...(me.email ? { blockerEmail: me.email } : {}),
    blockedUserId: peer.userId,
    ...(peer.email ? { blockedEmail: peer.email } : {}),
    createdAt: new Date().toISOString(),
  };
  poolingBlocks.set(block.id, block);
}

/** Loads the chat that a report or a block is about. */
async function chatForSafetyAction(req: Request, res: Response) {
  const { userId, userEmail } = getUserContext(req);
  if (!userId && !userEmail) {
    res.status(401).json({ success: false, message: 'Sign in required.' });
    return null;
  }
  const ride = poolingRides.get(String(req.params.rideId));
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
  return { ...opened, ride, me: { userId: userId || userEmail, email: userEmail }, peer: chatPeer(opened.thread, ride, opened.isHost) };
}

async function saveSafetyChange(res: Response) {
  lastRefresh = Date.now();
  try {
    await savePoolingStore();
    return true;
  } catch {
    void refreshPoolingStore(true);
    res.status(503).json({ success: false, message: 'Could not save this. Please try again.' });
    return false;
  }
}

// POST /api/pooling/chats/:rideId/block
router.post('/chats/:rideId/block', authenticateDealerUser, async (req: Request, res: Response) => {
  const chat = await chatForSafetyAction(req, res);
  if (!chat) return;
  await blockPeer(chat.me, chat.peer);
  if (await saveSafetyChange(res)) res.json({ success: true, thread: { ...chat.thread, blockedByMe: true } });
});

// POST /api/pooling/chats/:rideId/unblock
router.post('/chats/:rideId/unblock', authenticateDealerUser, async (req: Request, res: Response) => {
  const chat = await chatForSafetyAction(req, res);
  if (!chat) return;
  for (const [id, block] of poolingBlocks) if (hasBlocked(block, chat.me, chat.peer)) poolingBlocks.delete(id);
  if (await saveSafetyChange(res)) res.json({ success: true, thread: chat.thread });
});

// POST /api/pooling/chats/:rideId/report
router.post('/chats/:rideId/report', authenticateDealerUser, async (req: Request, res: Response) => {
  const chat = await chatForSafetyAction(req, res);
  if (!chat) return;
  const reason = String(req.body?.reason || '') as PoolingReport['reason'];
  if (!Object.prototype.hasOwnProperty.call(REPORT_REASONS, reason)) {
    return res.status(400).json({ success: false, message: 'Choose what went wrong.' });
  }
  const { me, peer, ride, thread, isHost } = chat;
  const mine = Array.from(poolingReports.values()).filter(r => ownsUser(r.reporterUserId, r.reporterEmail, me.userId, me.email));
  const existing = mine.find(
    r => r.status === 'OPEN' && r.rideId === ride.id && ownsUser(r.reportedUserId, r.reportedEmail, peer.userId, (peer.email || '').toLowerCase())
  );
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  if (!existing && mine.filter(r => Date.parse(r.createdAt) > dayAgo).length >= 10) {
    return res.status(429).json({ success: false, message: 'You have sent many reports today. Please email contact@afterbrakes.in.' });
  }
  const note = String(req.body?.note || '').trim().slice(0, 500);
  const riderName = findConfirmedBookingForChat(ride.id, thread.passengerUserId, thread.passengerEmail)?.passengerName || thread.passengerName;
  const report: PoolingReport = {
    id: existing?.id || `report-${randomUUID()}`,
    rideId: ride.id,
    reason,
    ...(note || existing?.note ? { note: note || existing?.note } : {}),
    reporterUserId: me.userId,
    ...(me.email ? { reporterEmail: me.email } : {}),
    reporterName: isHost ? ride.hostName : riderName,
    reportedUserId: peer.userId,
    ...(peer.email ? { reportedEmail: peer.email } : {}),
    reportedName: isHost ? riderName : ride.hostName,
    reportedRole: isHost ? 'passenger' : 'host',
    from: ride.from,
    to: ride.to,
    date: ride.date,
    time: ride.time,
    messages: thread.messages.slice(-30).map(({ senderName, senderRole, text, createdAt }) => ({ senderName, senderRole, text, createdAt })),
    status: 'OPEN',
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  poolingReports.set(report.id, report);
  if (req.body?.block === true) await blockPeer(me, peer);
  if (!(await saveSafetyChange(res))) return;
  if (!existing) {
    void sendChatReportEmail({ reason: REPORT_REASONS[reason], date: ride.date, time: ride.time })
      .catch(err => console.error('[Pooling] Report email failed:', err?.message || err));
  }
  const blockedByMe = Boolean(findBlock(me, peer));
  return res.json({ success: true, thread: { ...thread, ...(blockedByMe ? { blockedByMe } : {}) } });
});

export async function getAdminPoolingReports() {
  await refreshPoolingStore();
  return Array.from(poolingReports.values())
    .map(report => ({
      ...report,
      reasonLabel: REPORT_REASONS[report.reason] || report.reason,
      reportsAgainst: Array.from(poolingReports.values()).filter(
        other => ownsUser(other.reportedUserId, other.reportedEmail, report.reportedUserId, (report.reportedEmail || '').toLowerCase())
      ).length,
    }))
    .sort((a, b) => Number(b.status === 'OPEN') - Number(a.status === 'OPEN') || b.createdAt.localeCompare(a.createdAt));
}

export async function resolvePoolingReport(id: string) {
  await refreshPoolingStore();
  const report = poolingReports.get(id);
  if (!report) return null;
  const resolved: PoolingReport = { ...report, status: 'RESOLVED', resolvedAt: new Date().toISOString() };
  poolingReports.set(id, resolved);
  lastRefresh = Date.now();
  await savePoolingStore();
  return resolved;
}

export function isAccountTerminated(email?: string): boolean {
  const clean = String(email || '').trim().toLowerCase();
  return Boolean(clean && terminatedEmails.has(clean));
}

export async function ensureTerminatedEmailsLoaded(): Promise<void> {
  await refreshPoolingStore();
}

export async function getAdminPoolingMembers() {
  await refreshPoolingStore();
  const rideCounts = new Map<string, number>();
  for (const ride of poolingRides.values()) {
    const emailKey = (ride.hostEmail || '').trim().toLowerCase();
    if (emailKey) rideCounts.set(emailKey, (rideCounts.get(emailKey) || 0) + 1);
    if (ride.hostUserId) rideCounts.set(ride.hostUserId, (rideCounts.get(ride.hostUserId) || 0) + 1);
  }
  return Array.from(poolingProfiles.values())
    .map(p => {
      const emailKey = (p.email || '').trim().toLowerCase();
      const universityEmail = (p.universityEmail || resolveUserUniversityEmail(p.userId, p.email) || '').trim().toLowerCase();
      return {
        ...p,
        ...(universityEmail ? { universityEmail } : {}),
        ridesCount: (emailKey ? rideCounts.get(emailKey) : undefined) ?? rideCounts.get(p.userId) ?? 0,
      };
    })
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}

export interface AdminPoolingHailer {
  id: string;
  userId?: string;
  name: string;
  email: string;
  universityEmail?: string;
  phone?: string;
  bookingsCount: number;
  confirmedCount: number;
  totalSeatsBooked: number;
  totalSpent: number;
  lastRideFrom?: string;
  lastRideTo?: string;
  lastBookingDate?: string;
  createdAt?: string;
}

export async function getAdminPoolingHailers(): Promise<AdminPoolingHailer[]> {
  await refreshPoolingStore();
  const byKey = new Map<string, AdminPoolingHailer & { latestTs: number }>();

  const bookings = Array.from(poolingBookings.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  for (const b of bookings) {
    const cleanEmail = (b.passengerEmail || '').trim().toLowerCase();
    const cleanUserId = isConcreteUserId(b.passengerUserId) ? (b.passengerUserId || '').trim() : '';
    const key = cleanEmail || cleanUserId || b.id;
    if (!key) continue;

    const existing = byKey.get(key);
    const createdTs = new Date(b.createdAt || 0).getTime() || 0;
    const isCancelled = b.status === 'CANCELLED';
    const resolvedUni =
      (b.passengerUniversityEmail && isValidEmailFormat(b.passengerUniversityEmail)
        ? b.passengerUniversityEmail.trim().toLowerCase()
        : '') || resolveUserUniversityEmail(cleanUserId, cleanEmail);
    const resolvedPhone =
      (b.passengerPhone || '').trim() ||
      (cleanEmail ? accountPhones.get(`email:${cleanEmail}`)?.trim() : '') ||
      (cleanUserId ? accountPhones.get(`id:${cleanUserId}`)?.trim() : '') ||
      '';

    if (!existing) {
      byKey.set(key, {
        id: `hailer-${key}`,
        userId: cleanUserId || b.passengerUserId,
        name: b.passengerName || 'Pool Hailer',
        email: cleanEmail,
        ...(resolvedUni ? { universityEmail: resolvedUni } : {}),
        ...(resolvedPhone ? { phone: resolvedPhone } : {}),
        bookingsCount: 1,
        confirmedCount: isCancelled ? 0 : 1,
        totalSeatsBooked: isCancelled ? 0 : Number(b.seatsBooked || 0),
        totalSpent: isCancelled ? 0 : Number(b.totalAmount || 0),
        lastRideFrom: b.pickupLocation || b.from,
        lastRideTo: b.dropLocation || b.to,
        lastBookingDate: b.date,
        createdAt: b.createdAt,
        latestTs: createdTs,
      });
    } else {
      existing.bookingsCount += 1;
      if (!isCancelled) {
        existing.confirmedCount += 1;
        existing.totalSeatsBooked += Number(b.seatsBooked || 0);
        existing.totalSpent += Number(b.totalAmount || 0);
      }
      if (!existing.universityEmail && resolvedUni) existing.universityEmail = resolvedUni;
      if (!existing.phone && resolvedPhone) existing.phone = resolvedPhone;
      if (createdTs > existing.latestTs) {
        existing.latestTs = createdTs;
        existing.createdAt = b.createdAt;
        existing.lastRideFrom = b.pickupLocation || b.from;
        existing.lastRideTo = b.dropLocation || b.to;
        existing.lastBookingDate = b.date;
        if (b.passengerName) existing.name = b.passengerName;
      }
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => b.latestTs - a.latestTs)
    .map(({ latestTs: _ts, ...rest }) => rest);
}

export async function terminatePoolingAccountByEmail(email: string, userId?: string, profileId?: string) {
  await purgePoolingUserInternal(userId, email, profileId, true);
}

export async function purgePoolingUser(userId?: string, email?: string) {
  await purgePoolingUserInternal(userId, email, undefined, false);
}

async function purgePoolingUserInternal(userId?: string, email?: string, profileId?: string, blockEmail = false) {
  await refreshPoolingStore(true);
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (blockEmail && cleanEmail) {
    terminatedEmails.add(cleanEmail);
  }

  for (const [k, p] of poolingProfiles.entries()) {
    if (
      (profileId && p.id === profileId) ||
      (cleanEmail && p.email?.trim().toLowerCase() === cleanEmail) ||
      (userId && p.userId === userId)
    ) {
      poolingProfiles.delete(k);
    }
  }
  if (cleanEmail) accountStudentProfiles.delete(`email:${cleanEmail}`);
  if (userId) accountStudentProfiles.delete(`id:${userId}`);

  const purgedRideIds = new Set<string>();
  for (const [k, r] of poolingRides.entries()) {
    if ((cleanEmail && r.hostEmail?.trim().toLowerCase() === cleanEmail) || (userId && r.hostUserId === userId)) {
      poolingRides.delete(k);
      purgedRideIds.add(r.id);
    }
  }

  for (const [k, c] of poolingChats.entries()) {
    if (
      purgedRideIds.has(c.rideId) ||
      (cleanEmail && c.passengerEmail?.trim().toLowerCase() === cleanEmail) ||
      (userId && (c.hostUserId === userId || c.passengerUserId === userId))
    ) {
      poolingChats.delete(k);
    }
  }

  for (const [k, a] of poolingAlerts) {
    if ((cleanEmail && a.email === cleanEmail) || (userId && a.userId === userId)) poolingAlerts.delete(k);
  }

  for (const [k, b] of poolingBookings.entries()) {
    if (
      purgedRideIds.has(b.rideId) ||
      (cleanEmail && b.passengerEmail?.trim().toLowerCase() === cleanEmail) ||
      (userId && (b.hostUserId === userId || b.passengerUserId === userId))
    ) {
      poolingBookings.delete(k);
    }
  }

  const isThem = (id: string, mail?: string) =>
    Boolean((cleanEmail && mail?.trim().toLowerCase() === cleanEmail) || (userId && id === userId));
  for (const [k, block] of poolingBlocks) {
    if (isThem(block.blockerUserId, block.blockerEmail)) poolingBlocks.delete(k);
  }
  for (const [k, entry] of poolingRatings) {
    if (isThem(entry.hostUserId, entry.hostEmail)) poolingRatings.delete(k);
  }
  for (const [k, report] of poolingReports) {
    if (blockEmail && isThem(report.reportedUserId, report.reportedEmail) && report.status === 'OPEN') {
      poolingReports.set(k, { ...report, status: 'RESOLVED', resolvedAt: new Date().toISOString() });
    } else if (!blockEmail && isThem(report.reporterUserId, report.reporterEmail)) {
      // Someone who deletes their account leaves no contact details behind in a report they made.
      const { reporterEmail: _email, ...rest } = report;
      poolingReports.set(k, { ...rest, reporterUserId: '', reporterName: 'Deleted account' });
    }
  }

  lastRefresh = Date.now();
  await savePoolingStore();
  await removePushSubscriptionsFor(userId, cleanEmail)
    .catch(err => console.error('[Push] Could not remove phones:', err?.message || err));
}

export default router;
