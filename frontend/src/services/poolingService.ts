import axios from 'axios';
import { withRetry } from '../utils/retry';
import { askForNotifications } from './appNotifications';
import { postRating } from '../utils/ratingRequest';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const pendingOptimisticRides = new Map<string, PoolingRide>();
const pendingOptimisticBookings = new Map<string, PoolingBooking>();
const pendingOptimisticBookingPromises = new Map<string, Promise<PoolingBooking | null>>();
const pendingOptimisticSeatDeltas = new Map<string, number>();

let poolingChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    poolingChannel = new BroadcastChannel('ab_pooling_channel');
    poolingChannel.onmessage = (evt) => {
      try {
        sessionStorage.removeItem('explore_cached_pool_rides');
        localStorage.removeItem('explore_cached_pool_rides');
      } catch { }
      window.dispatchEvent(new CustomEvent('ab_pooling_updated', { detail: evt.data || { type: 'cross_tab' } }));
    };
  } catch {
    poolingChannel = null;
  }
}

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
  /** Average stars from passengers. Missing until someone has rated this host. */
  hostRating?: number;
  hostRatingCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PoolingRide {
  id: string;
  /** Host id, email and phone are only sent to the host; riders get the phone with their booking. */
  hostUserId?: string;
  hostEmail?: string;
  hostName: string;
  hostPhone?: string;
  /** Average stars from passengers. Missing until someone has rated this host. */
  hostRating?: number;
  hostRatingCount?: number;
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
  /** Estimated end of the ride, worked out by the server from its departure and distance. */
  endsAt?: number;
  rated?: boolean;
  rating?: number;
  /** The passenger said this ride never happened. */
  ratingSkipped?: boolean;
}

export const POOLING_CANCEL_WINDOW_MS = 60 * 60 * 1000;
export const POOLING_PAY_WINDOW_MS = 12 * 60 * 60 * 1000;

function parsePoolingRideTimestamp(date: string, time: string): number | null {
  const cleanDate = String(date || '').slice(0, 10);
  const parts = cleanDate.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  const [y, m, d] = parts;
  const match = String(time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  const rideMs = new Date(y, m - 1, d, hours, minutes, 0, 0).getTime();
  return Number.isFinite(rideMs) ? rideMs : null;
}

export function isWithinPoolingPayWindow(
  booking: Pick<PoolingBooking, 'status' | 'date' | 'time' | 'createdAt'>,
  nowMs = Date.now(),
): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  const rideMs = parsePoolingRideTimestamp(booking.date, booking.time);
  const createdMs = Date.parse(booking.createdAt);
  const payUntilFromRide = rideMs !== null ? rideMs + POOLING_PAY_WINDOW_MS : 0;
  const payUntilFromBooking = Number.isFinite(createdMs) ? createdMs + POOLING_PAY_WINDOW_MS : 0;
  const payUntilMs = Math.max(payUntilFromRide, payUntilFromBooking);
  if (payUntilMs <= 0) return true;
  return nowMs <= payUntilMs;
}

export function canCancelPoolingBooking(
  booking: Pick<PoolingBooking, 'status' | 'date' | 'time' | 'createdAt'>,
  nowMs = Date.now(),
): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  if (isPoolingRideExpired(booking.date, booking.time)) return false;
  const createdMs = Date.parse(booking.createdAt);
  if (!Number.isFinite(createdMs)) return false;
  const elapsedMs = nowMs - createdMs;
  if (elapsedMs < -5 * 60 * 1000) return false;
  return elapsedMs <= POOLING_CANCEL_WINDOW_MS;
}

export function getCancelWindowRemainingMinutes(
  booking: Pick<PoolingBooking, 'createdAt'>,
  nowMs = Date.now(),
): number {
  const createdMs = Date.parse(booking.createdAt);
  if (!Number.isFinite(createdMs)) return 0;
  const remainingMs = POOLING_CANCEL_WINDOW_MS - Math.max(0, nowMs - createdMs);
  return Math.max(0, Math.ceil(remainingMs / 60_000));
}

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
  /** Set when the signed-in person has blocked the other one. */
  blockedByMe?: boolean;
  updatedAt: string;
}

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

function getSavedRcKey(): string {
  try {
    const email = (localStorage.getItem('auth_email') || JSON.parse(localStorage.getItem('user') || '{}')?.email || '')
      .trim()
      .toLowerCase();
    return email ? `ab_pooling_rc:${email}` : 'ab_pooling_last_rc';
  } catch {
    return 'ab_pooling_last_rc';
  }
}

export function readSavedPoolingRcNumber(): string {
  try {
    return (
      localStorage.getItem(getSavedRcKey()) ||
      localStorage.getItem('ab_pooling_last_rc') ||
      ''
    )
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  } catch {
    return '';
  }
}

export function savePoolingRcNumber(rcNumber: string) {
  const clean = String(rcNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return;
  try {
    localStorage.setItem(getSavedRcKey(), clean);
    localStorage.setItem('ab_pooling_last_rc', clean);
  } catch { }
}

export function isPoolingRideExpired(date: string, time: string, nowMs = Date.now()): boolean {
  const cleanDate = String(date || '').slice(0, 10);
  const parts = cleanDate.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  const [y, m, d] = parts;
  const match = String(time || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    return nowMs > new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  const rideMs = new Date(y, m - 1, d, hours, minutes, 0, 0).getTime();
  return Number.isFinite(rideMs) ? nowMs > rideMs : false;
}

/** A ride is over at its estimated end. Bookings saved by an older version only know the departure. */
export function isPoolingTripOver(booking: Pick<PoolingBooking, 'date' | 'time' | 'endsAt'>, nowMs = Date.now()): boolean {
  return booking.endsAt ? nowMs >= booking.endsAt : isPoolingRideExpired(booking.date, booking.time, nowMs);
}

/** Finished rides can be rated once. The server checks this again with its own clock. */
export function canRatePoolingBooking(booking: PoolingBooking, nowMs = Date.now()): boolean {
  return booking.status === 'CONFIRMED' && !booking.rated && Boolean(booking.endsAt) && nowMs >= booking.endsAt!;
}

export interface PoolingProfilePrefill {
  name?: string;
  phone?: string;
  universityEmail?: string;
  collegeName?: string;
  collegeIdFrontUrl?: string;
  collegeIdBackUrl?: string;
}

export const getPoolingProfile = async (): Promise<{
  hasProfile: boolean;
  profile: PoolingProfile | null;
  prefill?: PoolingProfilePrefill;
}> => {
  try {
    const { data } = await axios.get(`${API_URL}/pooling/profile`, {
      headers: getAuthHeaders(),
      timeout: 10000,
    });
    const prefill = data?.prefill as PoolingProfilePrefill | undefined;
    const savedStudent = getSavedStudentCollegeDetails();
    if (
      (prefill?.phone && !getSavedAccountPhone()) ||
      (prefill?.universityEmail && !getSavedUniversityEmail()) ||
      (prefill?.collegeName && !savedStudent.collegeName) ||
      (prefill?.collegeIdFrontUrl && !savedStudent.collegeIdFrontUrl) ||
      (prefill?.collegeIdBackUrl && !savedStudent.collegeIdBackUrl)
    ) {
      syncAccountFieldsLocally({
        ...(prefill?.phone && !getSavedAccountPhone() ? { phone: prefill.phone } : {}),
        ...(prefill?.universityEmail && !getSavedUniversityEmail() ? { universityEmail: prefill.universityEmail } : {}),
        ...(prefill?.collegeName && !savedStudent.collegeName ? { collegeName: prefill.collegeName } : {}),
        ...(prefill?.collegeIdFrontUrl && !savedStudent.collegeIdFrontUrl ? { collegeIdFrontUrl: prefill.collegeIdFrontUrl } : {}),
        ...(prefill?.collegeIdBackUrl && !savedStudent.collegeIdBackUrl ? { collegeIdBackUrl: prefill.collegeIdBackUrl } : {}),
      });
    }
    if (data?.profile) {
      localStorage.setItem('ab_pooling_profile', JSON.stringify(data.profile));
      const p = data.profile as PoolingProfile;
      syncAccountFieldsLocally({
        ...(p.phone ? { phone: p.phone } : {}),
        ...(p.universityEmail ? { universityEmail: p.universityEmail } : {}),
        ...(p.name ? { name: p.name } : {}),
        ...(p.collegeName ? { collegeName: p.collegeName } : {}),
        ...(p.collegeIdFrontUrl ? { collegeIdFrontUrl: p.collegeIdFrontUrl } : {}),
        ...(p.collegeIdBackUrl ? { collegeIdBackUrl: p.collegeIdBackUrl } : {}),
      });
      return { hasProfile: Boolean(data.hasProfile), profile: p, prefill };
    }
    localStorage.removeItem('ab_pooling_profile');
    return { hasProfile: false, profile: null, prefill };
  } catch (err: any) {
    if (err?.response?.status === 401 || err?.response?.status === 403) {
      localStorage.removeItem('ab_pooling_profile');
      return { hasProfile: false, profile: null };
    }
    try {
      const cached = localStorage.getItem('ab_pooling_profile');
      if (cached) {
        const parsed = JSON.parse(cached) as PoolingProfile;
        return {
          hasProfile: Boolean(parsed?.verified),
          profile: parsed,
          prefill: { phone: parsed?.phone || '', universityEmail: parsed?.universityEmail || '' },
        };
      }
    } catch { }
    return { hasProfile: false, profile: null };
  }
};

export const savePoolingProfile = async (payload: {
  phone: string;
  universityEmail: string;
  collegeName: string;
  collegeIdFrontUrl: string;
  collegeIdBackUrl: string;
  dlUrl: string;
  dlBackUrl?: string;
  upiId: string;
  name?: string;
}): Promise<PoolingProfile> => {
  const { data } = await axios.post(`${API_URL}/pooling/profile`, payload, {
    headers: getAuthHeaders(),
    timeout: 15000,
  });
  if (!data?.success || !data.profile) {
    throw new Error(data?.message || 'Failed to save student verification');
  }
  const savedProfile = data.profile as PoolingProfile;
  localStorage.setItem('ab_pooling_profile', JSON.stringify(savedProfile));
  syncAccountFieldsLocally({
    ...(savedProfile.phone ? { phone: savedProfile.phone } : {}),
    ...(savedProfile.universityEmail ? { universityEmail: savedProfile.universityEmail } : {}),
    ...(savedProfile.name ? { name: savedProfile.name } : {}),
  });
  return savedProfile;
};

let recentMyRides: PoolingRide[] | undefined;
let myRidesLoaded = false;
let myRidesOwner = '';

function syncMyRidesOwner() {
  const owner = getSavedRcKey();
  if (owner !== myRidesOwner) {
    myRidesOwner = owner;
    recentMyRides = undefined;
    myRidesLoaded = false;
  }
}

export function knownMyPoolingRides(): boolean {
  syncMyRidesOwner();
  if (myRidesLoaded || recentMyRides !== undefined) return true;
  try {
    return localStorage.getItem('ab_my_pooling_rides') !== null;
  } catch {
    return false;
  }
}

export function readCachedMyRides(): PoolingRide[] {
  syncMyRidesOwner();
  if (recentMyRides !== undefined) {
    return recentMyRides.filter(r => r.status === 'ACTIVE' && !isPoolingRideExpired(r.date, r.time));
  }
  try {
    const raw = localStorage.getItem('ab_my_pooling_rides');
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const active = (parsed as PoolingRide[]).filter(
      r => r.status === 'ACTIVE' && !isPoolingRideExpired(r.date, r.time)
    );
    recentMyRides = active;
    if (active.length !== parsed.length) {
      localStorage.setItem('ab_my_pooling_rides', JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

export function readCachedHostBookings(): PoolingBooking[] {
  try {
    const raw = localStorage.getItem('ab_host_pooling_bookings');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readCachedChats(): PoolingChatThread[] {
  try {
    const raw = localStorage.getItem('ab_pooling_chats');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const getMyPoolingRides = async (): Promise<PoolingRide[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/my-rides`, {
    headers: getAuthHeaders(),
    timeout: 7500,
  });
  const serverRides = (Array.isArray(data?.rides) ? (data.rides as PoolingRide[]) : []).filter(
    r => r.status === 'ACTIVE' && !isPoolingRideExpired(r.date, r.time)
  );
  const serverIds = new Set(serverRides.map(r => r.id));
  const pending = Array.from(pendingOptimisticRides.values()).filter(
    r => !serverIds.has(r.id) && r.status === 'ACTIVE' && !isPoolingRideExpired(r.date, r.time)
  );
  const rides = [...pending, ...serverRides];
  recentMyRides = rides;
  myRidesLoaded = true;
  try {
    localStorage.setItem('ab_my_pooling_rides', JSON.stringify(rides));
  } catch { }
  return rides;
};

export interface CreatePoolingRidePayload {
  id?: string;
  from: string;
  to: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  date: string;
  time: string;
  vehicleType: 'car' | 'bike' | 'scooty';
  vehicleManufacturer?: string;
  vehicleModel?: string;
  mileageKmpl?: number;
  fuelPricePerLitre?: number;
  rcNumber: string;
  totalSeats: number;
  pricePerSeat?: number;
}

export const createPoolingRide = async (payload: CreatePoolingRidePayload): Promise<PoolingRide> => {
  const { data } = await axios.post(`${API_URL}/pooling/rides`, payload, {
    headers: getAuthHeaders(),
    timeout: 15000,
  });
  if (!data?.success || !data.ride) {
    throw new Error(data?.message || 'Could not create ride');
  }
  const ride = data.ride as PoolingRide;
  savePoolingRcNumber(ride.rcNumber || payload.rcNumber);
  try {
    const next = [ride, ...readCachedMyRides().filter(r => r.id !== ride.id)];
    recentMyRides = next;
    myRidesLoaded = true;
    localStorage.setItem('ab_my_pooling_rides', JSON.stringify(next));
  } catch { }
  notifyPoolingUpdated('ride_created', ride);
  return ride;
};

export function createPoolingRideOptimistic(payload: CreatePoolingRidePayload): {
  ride: PoolingRide;
  done: Promise<PoolingRide | null>;
} {
  const rideId = payload.id || `ride-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  let hostUserId = '';
  let hostEmail = '';
  let hostName = 'Student Host';
  let hostPhone = getSavedAccountPhone();
  let collegeName = '';
  try {
    const p = JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}');
    const up = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const u = JSON.parse(localStorage.getItem('user') || '{}');
    hostUserId = p.userId || u.id || u._id || '';
    hostEmail = p.email || u.email || '';
    hostName = p.name || up.name || u.name || p.collegeName || 'Student Host';
    if (!hostPhone && p.phone) hostPhone = p.phone;
    collegeName = p.collegeName || '';
  } catch { }

  const nowIso = new Date().toISOString();
  const optimisticRide: PoolingRide = {
    id: rideId,
    hostUserId,
    ...(hostEmail ? { hostEmail } : {}),
    hostName,
    hostPhone,
    collegeName,
    vehicleType: payload.vehicleType,
    ...(payload.vehicleManufacturer ? { vehicleManufacturer: payload.vehicleManufacturer } : {}),
    ...(payload.vehicleModel ? { vehicleModel: payload.vehicleModel } : {}),
    ...(payload.mileageKmpl !== undefined ? { mileageKmpl: payload.mileageKmpl } : {}),
    ...(payload.fuelPricePerLitre !== undefined ? { fuelPricePerLitre: payload.fuelPricePerLitre } : {}),
    rcNumber: payload.rcNumber,
    from: payload.from,
    to: payload.to,
    ...(payload.fromLat !== undefined ? { fromLat: payload.fromLat } : {}),
    ...(payload.fromLng !== undefined ? { fromLng: payload.fromLng } : {}),
    ...(payload.toLat !== undefined ? { toLat: payload.toLat } : {}),
    ...(payload.toLng !== undefined ? { toLng: payload.toLng } : {}),
    date: payload.date,
    time: payload.time,
    totalSeats: payload.totalSeats,
    availableSeats: payload.totalSeats,
    pricePerSeat: Math.round(payload.pricePerSeat || 0),
    status: 'ACTIVE',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  pendingOptimisticRides.set(rideId, optimisticRide);
  savePoolingRcNumber(payload.rcNumber);
  try {
    sessionStorage.removeItem('ab_pooling_ride_error');
    const nextMy = [optimisticRide, ...readCachedMyRides().filter(r => r.id !== rideId)];
    recentMyRides = nextMy;
    myRidesLoaded = true;
    localStorage.setItem('ab_my_pooling_rides', JSON.stringify(nextMy));
    const nextAvail = [optimisticRide, ...readCachedAvailableRides().filter(r => r.id !== rideId)];
    localStorage.setItem('ab_pooling_available_rides', JSON.stringify(nextAvail));
  } catch { }
  notifyPoolingUpdated('ride_created', optimisticRide);

  void askForNotifications();
  const done = createPoolingRide({ ...payload, id: rideId })
    .then((savedRide) => {
      pendingOptimisticRides.delete(rideId);
      try {
        const nextAvail = [savedRide, ...readCachedAvailableRides().filter(r => r.id !== savedRide.id)];
        localStorage.setItem('ab_pooling_available_rides', JSON.stringify(nextAvail));
      } catch { }
      notifyPoolingUpdated('ride_created', savedRide);
      return savedRide;
    })
    .catch((err: any) => {
      pendingOptimisticRides.delete(rideId);
      const errMsg = err?.response?.data?.message || err?.message || 'Could not post ride. Please try again.';
      try {
        sessionStorage.setItem('ab_pooling_ride_error', errMsg);
        const rolledBackMy = readCachedMyRides().filter(r => r.id !== rideId);
        recentMyRides = rolledBackMy;
        localStorage.setItem('ab_my_pooling_rides', JSON.stringify(rolledBackMy));
        const rolledBackAvail = readCachedAvailableRides().filter(r => r.id !== rideId);
        localStorage.setItem('ab_pooling_available_rides', JSON.stringify(rolledBackAvail));
      } catch { }
      notifyPoolingUpdated('ride_rollback', { id: rideId, message: errMsg });
      return null;
    });

  return { ride: optimisticRide, done };
}

export const deletePoolingRide = async (rideId: string): Promise<boolean> => {
  const { data } = await axios.delete(`${API_URL}/pooling/rides/${encodeURIComponent(rideId)}`, {
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  if (data?.success) {
    try {
      const updated = readCachedMyRides().filter(r => r.id !== rideId);
      recentMyRides = updated;
      myRidesLoaded = true;
      localStorage.setItem('ab_my_pooling_rides', JSON.stringify(updated));
    } catch { }
    notifyPoolingUpdated('ride_deleted', { id: rideId });
  }
  return data?.success === true;
};

export function notifyPoolingUpdated(type: string, payload?: unknown) {
  try {
    sessionStorage.removeItem('explore_cached_pool_rides');
    localStorage.removeItem('explore_cached_pool_rides');
    localStorage.setItem('ab_pooling_sync_ts', String(Date.now()));
  } catch { }
  try {
    poolingChannel?.postMessage({ type, payload });
  } catch { }
  window.dispatchEvent(new CustomEvent('ab_pooling_updated', { detail: { type, payload } }));
}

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

export function isValidUniversityEmail(value: string): boolean {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const domain = email.split('@')[1] || '';
  if (!domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  return true;
}

function syncAccountFieldsLocally(fields: {
  phone?: string;
  universityEmail?: string;
  name?: string;
  collegeName?: string;
  collegeIdFrontUrl?: string;
  collegeIdBackUrl?: string;
}) {
  try {
    const patch: Record<string, string> = {};
    if (fields.phone?.trim()) patch.phone = fields.phone.trim();
    if (fields.universityEmail?.trim()) patch.universityEmail = fields.universityEmail.trim().toLowerCase();
    if (fields.name?.trim()) patch.name = fields.name.trim();
    if (fields.collegeName?.trim()) patch.collegeName = fields.collegeName.trim();
    if (fields.collegeIdFrontUrl?.trim()) patch.collegeIdFrontUrl = fields.collegeIdFrontUrl.trim();
    if (fields.collegeIdBackUrl?.trim()) patch.collegeIdBackUrl = fields.collegeIdBackUrl.trim();
    if (Object.keys(patch).length === 0) return;

    const rawProfile = localStorage.getItem('ab_user_profile');
    const prevProfile = rawProfile ? JSON.parse(rawProfile) : {};
    localStorage.setItem('ab_user_profile', JSON.stringify({ ...prevProfile, ...patch }));

    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const prevUser = JSON.parse(rawUser);
      localStorage.setItem('user', JSON.stringify({ ...prevUser, ...patch }));
    }

    const rawPool = localStorage.getItem('ab_pooling_profile');
    if (rawPool) {
      const prevPool = JSON.parse(rawPool);
      localStorage.setItem('ab_pooling_profile', JSON.stringify({ ...prevPool, ...patch }));
    }
  } catch { }
}

export interface StudentCollegeDetails {
  collegeName: string;
  collegeIdFrontUrl: string;
  collegeIdBackUrl: string;
}

export function getSavedStudentCollegeDetails(): StudentCollegeDetails {
  try {
    const poolProf = JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}');
    const userProf = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const pick = (key: keyof StudentCollegeDetails) => {
      for (const src of [poolProf, userProf, user]) {
        const v = String(src?.[key] || '').trim();
        if (v) return v;
      }
      return '';
    };
    return {
      collegeName: pick('collegeName'),
      collegeIdFrontUrl: pick('collegeIdFrontUrl'),
      collegeIdBackUrl: pick('collegeIdBackUrl'),
    };
  } catch {
    return { collegeName: '', collegeIdFrontUrl: '', collegeIdBackUrl: '' };
  }
}

export function saveStudentCollegeDetailsLocally(details: Partial<StudentCollegeDetails> & { universityEmail?: string }) {
  syncAccountFieldsLocally(details);
}

export function getSavedAccountPhone(): string {
  try {
    const sources = [
      JSON.parse(localStorage.getItem('ab_user_profile') || '{}')?.phone,
      JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}')?.phone,
      JSON.parse(localStorage.getItem('user') || '{}')?.phone,
      JSON.parse(localStorage.getItem('ab_dealer_profile') || '{}')?.phone,
    ];
    for (const raw of sources) {
      const s = String(raw || '').trim();
      const digits = s.replace(/\D/g, '');
      if (digits.length >= 10) return s;
    }
  } catch { }
  return '';
}

export function getSavedUniversityEmail(): string {
  try {
    const sources = [
      JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}')?.universityEmail,
      JSON.parse(localStorage.getItem('ab_user_profile') || '{}')?.universityEmail,
      JSON.parse(localStorage.getItem('user') || '{}')?.universityEmail,
    ];
    for (const raw of sources) {
      const s = String(raw || '').trim().toLowerCase();
      if (isValidUniversityEmail(s)) return s;
    }
  } catch { }
  return '';
}

export async function syncSavedAccountPhone(phone: string, name?: string): Promise<void> {
  const cleanPhone = String(phone || '').trim();
  if (!cleanPhone) return;
  syncAccountFieldsLocally({ phone: cleanPhone, ...(name ? { name } : {}) });
  notifyPoolingUpdated('phone_updated', { phone: cleanPhone });
  const token = localStorage.getItem('token');
  if (token) {
    await axios.put(
      `${API_URL}/auth/me`,
      { ...(name ? { name } : {}), phone: cleanPhone },
      { headers: getAuthHeaders(), timeout: 8000 }
    ).catch(() => { });
  }
}

export async function syncSavedUniversityEmail(universityEmail: string, name?: string): Promise<void> {
  const cleanUni = String(universityEmail || '').trim().toLowerCase();
  if (!isValidUniversityEmail(cleanUni)) return;
  syncAccountFieldsLocally({ universityEmail: cleanUni, ...(name ? { name } : {}) });
  const token = localStorage.getItem('token');
  if (token) {
    await axios.put(
      `${API_URL}/auth/me`,
      { ...(name ? { name } : {}), universityEmail: cleanUni },
      { headers: getAuthHeaders(), timeout: 8000 }
    ).catch(() => { });
  }
}

export function readCachedAvailableRides(): PoolingRide[] {
  try {
    const raw = localStorage.getItem('ab_pooling_available_rides');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? (parsed as PoolingRide[]).filter(
        r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time)
      )
      : [];
  } catch {
    return [];
  }
}

export const searchPoolingRides = async (
  params: {
    from?: string;
    to?: string;
    date?: string;
    fromLat?: number;
    fromLng?: number;
    toLat?: number;
    toLng?: number;
    radiusKm?: number;
  },
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<PoolingRide[]> => {
  const queryParams = forceRefresh
    ? { ...params, refresh: '1', _t: Date.now() }
    : params;
  const { data } = await axios.get(`${API_URL}/pooling/rides/search`, {
    params: queryParams,
    signal,
    timeout: 5500,
  });
  const rawRides = (Array.isArray(data?.rides) ? (data.rides as PoolingRide[]) : []).filter(
    r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time)
  );
  const rides = rawRides
    .map(r => {
      const delta = pendingOptimisticSeatDeltas.get(r.id) || 0;
      return delta > 0 ? { ...r, availableSeats: Math.max(0, r.availableSeats - delta) } : r;
    })
    .filter(r => r.availableSeats > 0);
  if (!params.from && !params.to && !params.date) {
    try {
      localStorage.setItem('ab_pooling_available_rides', JSON.stringify(rides));
    } catch { }
  }
  return rides;
};

export interface PoolingRideAlert {
  id: string;
  from: string;
  to: string;
  date: string;
}

export const getRideAlerts = async (signal?: AbortSignal): Promise<PoolingRideAlert[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/alerts`, { headers: getAuthHeaders(), signal, timeout: 8000 });
  return Array.isArray(data?.alerts) ? data.alerts : [];
};

export const createRideAlert = async (trip: {
  from: string;
  to: string;
  date: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
}): Promise<PoolingRideAlert> => {
  const asked = askForNotifications(); // straight from the tap, or an iPhone will not ask
  const { data } = await axios.post(`${API_URL}/pooling/alerts`, trip, { headers: getAuthHeaders(), timeout: 12000 });
  await asked;
  return data.alert;
};

export const deleteRideAlert = async (id: string): Promise<void> => {
  await axios.delete(`${API_URL}/pooling/alerts/${encodeURIComponent(id)}`, { headers: getAuthHeaders(), timeout: 8000 });
};

export const getPoolingRideById = async (rideId: string): Promise<PoolingRide | null> => {
  const { data } = await axios.get(`${API_URL}/pooling/rides/${encodeURIComponent(rideId)}`, {
    timeout: 10000,
  });
  return data?.ride || null;
};

export const bookPoolingRide = async (
  rideId: string,
  seats: number,
  points?: {
    pickupLocation?: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLocation?: string;
    dropLat?: number;
    dropLng?: number;
    passengerPhone?: string;
    passengerUniversityEmail?: string;
    passengerCollegeName?: string;
    passengerCollegeIdFrontUrl?: string;
    passengerCollegeIdBackUrl?: string;
  }
): Promise<{ booking: PoolingBooking; ride: PoolingRide }> => {
  let passengerName = 'Student';
  let passengerPhone = String(points?.passengerPhone || '').trim();
  let passengerUniversityEmail = String(points?.passengerUniversityEmail || '').trim().toLowerCase();
  const savedStudent = getSavedStudentCollegeDetails();
  let passengerCollegeName = String(points?.passengerCollegeName || savedStudent.collegeName || '').trim();
  let passengerCollegeIdFrontUrl = String(points?.passengerCollegeIdFrontUrl || savedStudent.collegeIdFrontUrl || '').trim();
  let passengerCollegeIdBackUrl = String(points?.passengerCollegeIdBackUrl || savedStudent.collegeIdBackUrl || '').trim();
  try {
    const profile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const poolingProf = JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    passengerName = profile.name || poolingProf.name || user.name || user.email?.split('@')[0] || 'Student';
    if (!passengerPhone) {
      passengerPhone = getSavedAccountPhone();
    }
    if (!isValidUniversityEmail(passengerUniversityEmail)) {
      passengerUniversityEmail = getSavedUniversityEmail();
    }
  } catch { }

  const { data } = await axios.post(
    `${API_URL}/pooling/rides/${encodeURIComponent(rideId)}/book`,
    {
      seats,
      passengerName,
      passengerPhone,
      ...(isValidUniversityEmail(passengerUniversityEmail) ? { passengerUniversityEmail } : {}),
      ...(passengerCollegeName ? { passengerCollegeName } : {}),
      ...(passengerCollegeIdFrontUrl ? { passengerCollegeIdFrontUrl } : {}),
      ...(passengerCollegeIdBackUrl ? { passengerCollegeIdBackUrl } : {}),
      ...(points?.pickupLocation ? { pickupLocation: points.pickupLocation } : {}),
      ...(points?.pickupLat !== undefined ? { pickupLat: points.pickupLat } : {}),
      ...(points?.pickupLng !== undefined ? { pickupLng: points.pickupLng } : {}),
      ...(points?.dropLocation ? { dropLocation: points.dropLocation } : {}),
      ...(points?.dropLat !== undefined ? { dropLat: points.dropLat } : {}),
      ...(points?.dropLng !== undefined ? { dropLng: points.dropLng } : {}),
    },
    { headers: getAuthHeaders(), timeout: 25000 }
  );
  if (!data?.success || !data.booking) {
    throw new Error(data?.message || 'Could not book seat');
  }
  const booking = data.booking as PoolingBooking;
  if (passengerPhone) {
    void syncSavedAccountPhone(passengerPhone);
  }
  if (isValidUniversityEmail(passengerUniversityEmail)) {
    void syncSavedUniversityEmail(passengerUniversityEmail);
  }
  if (passengerCollegeName || passengerCollegeIdFrontUrl || passengerCollegeIdBackUrl) {
    syncAccountFieldsLocally({
      ...(passengerCollegeName ? { collegeName: passengerCollegeName } : {}),
      ...(passengerCollegeIdFrontUrl ? { collegeIdFrontUrl: passengerCollegeIdFrontUrl } : {}),
      ...(passengerCollegeIdBackUrl ? { collegeIdBackUrl: passengerCollegeIdBackUrl } : {}),
    });
  }
  try {
    const existing = readCachedCustomerPoolingBookings().filter(b => b.id !== booking.id);
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify([booking, ...existing]));
    if (data.ride?.id) {
      const nextAvail = readCachedAvailableRides()
        .map(r => (r.id === data.ride.id ? (data.ride as PoolingRide) : r))
        .filter(r => r.availableSeats > 0);
      localStorage.setItem('ab_pooling_available_rides', JSON.stringify(nextAvail));
    }
  } catch { }
  notifyPoolingUpdated('booking_created', booking);
  return { booking, ride: data.ride };
};

export const getHostPoolingBookings = async (): Promise<PoolingBooking[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/bookings`, {
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  const bookings = Array.isArray(data?.bookings) ? (data.bookings as PoolingBooking[]) : [];
  try {
    localStorage.setItem('ab_host_pooling_bookings', JSON.stringify(bookings));
  } catch { }
  return bookings;
};

export function readCachedCustomerPoolingBookings(): PoolingBooking[] {
  try {
    const raw = localStorage.getItem('ab_customer_pooling_bookings');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function bookPoolingRideOptimistic(
  ride: PoolingRide,
  seats: number,
  points?: {
    pickupLocation?: string;
    pickupLat?: number;
    pickupLng?: number;
    dropLocation?: string;
    dropLat?: number;
    dropLng?: number;
    passengerPhone?: string;
    passengerUniversityEmail?: string;
    passengerCollegeName?: string;
    passengerCollegeIdFrontUrl?: string;
    passengerCollegeIdBackUrl?: string;
    pricePerSeatOverride?: number;
  }
): { booking: PoolingBooking; updatedRide: PoolingRide; done: Promise<PoolingBooking | null> } {
  const tempId = `opt-pbook-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let passengerUserId = '';
  let passengerEmail = '';
  let passengerName = 'Student';
  try {
    const profile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const poolingProf = JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    passengerUserId = user.id || user._id || poolingProf.userId || '';
    passengerEmail = user.email || poolingProf.email || '';
    passengerName = profile.name || poolingProf.name || user.name || user.email?.split('@')[0] || 'Student';
  } catch { }

  const savedStudent = getSavedStudentCollegeDetails();
  const passengerPhone = String(points?.passengerPhone || getSavedAccountPhone() || '').trim();
  const passengerUniversityEmail = String(
    points?.passengerUniversityEmail || getSavedUniversityEmail() || ''
  ).trim().toLowerCase();
  const passengerCollegeName = String(points?.passengerCollegeName || savedStudent.collegeName || '').trim();
  const passengerCollegeIdFrontUrl = String(points?.passengerCollegeIdFrontUrl || savedStudent.collegeIdFrontUrl || '').trim();
  const passengerCollegeIdBackUrl = String(points?.passengerCollegeIdBackUrl || savedStudent.collegeIdBackUrl || '').trim();

  if (
    passengerPhone ||
    isValidUniversityEmail(passengerUniversityEmail) ||
    passengerCollegeName ||
    passengerCollegeIdFrontUrl ||
    passengerCollegeIdBackUrl
  ) {
    syncAccountFieldsLocally({
      ...(passengerPhone ? { phone: passengerPhone } : {}),
      ...(isValidUniversityEmail(passengerUniversityEmail) ? { universityEmail: passengerUniversityEmail } : {}),
      ...(passengerCollegeName ? { collegeName: passengerCollegeName } : {}),
      ...(passengerCollegeIdFrontUrl ? { collegeIdFrontUrl: passengerCollegeIdFrontUrl } : {}),
      ...(passengerCollegeIdBackUrl ? { collegeIdBackUrl: passengerCollegeIdBackUrl } : {}),
    });
  }

  const effectivePricePerSeat =
    typeof points?.pricePerSeatOverride === 'number' && Number.isFinite(points.pricePerSeatOverride) && points.pricePerSeatOverride > 0
      ? Math.round(points.pricePerSeatOverride)
      : ride.pricePerSeat;

  const booking: PoolingBooking = {
    id: tempId,
    bookingReference: `ABP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    rideId: ride.id,
    hostUserId: ride.hostUserId || '',
    hostName: ride.hostName,
    hostPhone: ride.hostPhone,
    passengerUserId: passengerUserId || passengerEmail,
    passengerName,
    passengerEmail,
    ...(isValidUniversityEmail(passengerUniversityEmail) ? { passengerUniversityEmail } : {}),
    ...(passengerCollegeName ? { passengerCollegeName } : {}),
    ...(passengerCollegeIdFrontUrl ? { passengerCollegeIdFrontUrl } : {}),
    ...(passengerCollegeIdBackUrl ? { passengerCollegeIdBackUrl } : {}),
    passengerPhone,
    seatsBooked: seats,
    pricePerSeat: effectivePricePerSeat,
    totalAmount: seats * effectivePricePerSeat,
    from: ride.from,
    to: ride.to,
    date: ride.date,
    time: ride.time,
    collegeName: ride.collegeName,
    vehicleType: ride.vehicleType,
    ...(ride.vehicleManufacturer ? { vehicleManufacturer: ride.vehicleManufacturer } : {}),
    ...(ride.vehicleModel ? { vehicleModel: ride.vehicleModel } : {}),
    ...(ride.rcNumber ? { rcNumber: ride.rcNumber } : {}),
    ...(ride.fromLat !== undefined ? { fromLat: ride.fromLat } : {}),
    ...(ride.fromLng !== undefined ? { fromLng: ride.fromLng } : {}),
    ...(ride.toLat !== undefined ? { toLat: ride.toLat } : {}),
    ...(ride.toLng !== undefined ? { toLng: ride.toLng } : {}),
    ...(points?.pickupLocation ? { pickupLocation: points.pickupLocation } : {}),
    ...(points?.pickupLat !== undefined ? { pickupLat: points.pickupLat } : {}),
    ...(points?.pickupLng !== undefined ? { pickupLng: points.pickupLng } : {}),
    ...(points?.dropLocation ? { dropLocation: points.dropLocation } : {}),
    ...(points?.dropLat !== undefined ? { dropLat: points.dropLat } : {}),
    ...(points?.dropLng !== undefined ? { dropLng: points.dropLng } : {}),
    status: 'CONFIRMED',
    createdAt: new Date().toISOString(),
  };

  const updatedRide: PoolingRide = {
    ...ride,
    availableSeats: Math.max(0, ride.availableSeats - seats),
    updatedAt: new Date().toISOString(),
  };

  pendingOptimisticBookings.set(tempId, booking);
  pendingOptimisticSeatDeltas.set(ride.id, (pendingOptimisticSeatDeltas.get(ride.id) || 0) + seats);

  try {
    sessionStorage.removeItem('ab_pooling_booking_error');
    const existing = readCachedCustomerPoolingBookings().filter(b => b.id !== tempId);
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify([booking, ...existing]));
    const avail = readCachedAvailableRides()
      .map(r => (r.id === ride.id ? updatedRide : r))
      .filter(r => r.availableSeats > 0);
    localStorage.setItem('ab_pooling_available_rides', JSON.stringify(avail));
  } catch { }
  notifyPoolingUpdated('booking_created', booking);

  void askForNotifications();
  const done = bookPoolingRide(ride.id, seats, points)
    .then(({ booking: realBooking }) => {
      pendingOptimisticBookings.delete(tempId);
      pendingOptimisticBookingPromises.delete(tempId);
      const remainingDelta = Math.max(0, (pendingOptimisticSeatDeltas.get(ride.id) || 0) - seats);
      if (remainingDelta > 0) pendingOptimisticSeatDeltas.set(ride.id, remainingDelta);
      else pendingOptimisticSeatDeltas.delete(ride.id);
      try {
        const next = [
          realBooking,
          ...readCachedCustomerPoolingBookings().filter(b => b.id !== tempId && b.id !== realBooking.id),
        ];
        localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(next));
      } catch { }
      notifyPoolingUpdated('booking_created', realBooking);
      return realBooking;
    })
    .catch((err: any) => {
      pendingOptimisticBookings.delete(tempId);
      pendingOptimisticBookingPromises.delete(tempId);
      const remainingDelta = Math.max(0, (pendingOptimisticSeatDeltas.get(ride.id) || 0) - seats);
      if (remainingDelta > 0) pendingOptimisticSeatDeltas.set(ride.id, remainingDelta);
      else pendingOptimisticSeatDeltas.delete(ride.id);
      const errMsg = err?.response?.data?.message || err?.message || 'Could not confirm seat booking.';
      try {
        sessionStorage.setItem('ab_pooling_booking_error', errMsg);
        const rolledBack = readCachedCustomerPoolingBookings().filter(b => b.id !== tempId);
        localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(rolledBack));
      } catch { }
      notifyPoolingUpdated('booking_rollback', { rideId: ride.id, message: errMsg });
      return null;
    });

  pendingOptimisticBookingPromises.set(tempId, done);
  return { booking, updatedRide, done };
}

export const cancelPoolingBooking = async (
  bookingId: string,
): Promise<{ booking: PoolingBooking; ride?: PoolingRide }> => {
  const { data } = await axios.post(
    `${API_URL}/pooling/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {},
    { headers: getAuthHeaders(), timeout: 10000 }
  );
  if (!data?.success || !data.booking) {
    throw new Error(data?.message || 'Could not cancel booking.');
  }
  const cancelledBooking = data.booking as PoolingBooking;
  try {
    const next = readCachedCustomerPoolingBookings().map(b =>
      b.id === cancelledBooking.id ? cancelledBooking : b
    );
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(next));
    if (data.ride?.id) {
      const ride = data.ride as PoolingRide;
      const existingAvail = readCachedAvailableRides();
      const hasRide = existingAvail.some(r => r.id === ride.id);
      const nextAvail = hasRide
        ? existingAvail.map(r => (r.id === ride.id ? ride : r))
        : [ride, ...existingAvail];
      localStorage.setItem('ab_pooling_available_rides', JSON.stringify(nextAvail));
    }
  } catch { }
  notifyPoolingUpdated('booking_cancelled', cancelledBooking);
  return { booking: cancelledBooking, ride: data.ride };
};

/** Takes more or fewer seats on a ride that is already booked, keeping it one booking. */
export async function changePoolingSeats(booking: PoolingBooking, seats: number): Promise<{ booking: PoolingBooking; ride: PoolingRide }> {
  // A booking made a moment ago may still be on its way to the server.
  const bookingId = (await pendingOptimisticBookingPromises.get(booking.id))?.id || booking.id;
  try {
    const { data } = await axios.post(
      `${API_URL}/pooling/bookings/${encodeURIComponent(bookingId)}/seats`,
      { seats },
      { headers: getAuthHeaders(), timeout: 15_000 },
    );
    const changed = data as { booking: PoolingBooking; ride: PoolingRide };
    try {
      localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(
        readCachedCustomerPoolingBookings().map(b => (b.id === bookingId ? { ...b, ...changed.booking } : b)),
      ));
      localStorage.setItem('ab_pooling_available_rides', JSON.stringify(
        readCachedAvailableRides().map(r => (r.id === changed.ride.id ? { ...r, ...changed.ride } : r)).filter(r => r.availableSeats > 0),
      ));
    } catch { }
    notifyPoolingUpdated('seats_changed', changed.booking);
    return changed;
  } catch (err) {
    const reply = axios.isAxiosError(err) ? err.response : undefined;
    throw new Error(
      reply ? reply.data?.message || 'Could not change your seats. Please try again.' : 'No connection. Check your internet and try again.',
      { cause: err },
    );
  }
}

export function cancelPoolingBookingOptimistic(booking: PoolingBooking): {
  cancelledBooking: PoolingBooking;
  done: Promise<PoolingBooking | null>;
} {
  const cancelledAt = new Date().toISOString();
  const cancelledBooking: PoolingBooking = {
    ...booking,
    status: 'CANCELLED',
    cancelledAt,
  };
  const previousList = readCachedCustomerPoolingBookings();
  const previousAvailRaw = (() => {
    try { return localStorage.getItem('ab_pooling_available_rides'); } catch { return null; }
  })();

  try {
    sessionStorage.removeItem('ab_pooling_booking_error');
    const next = previousList.map(b => (b.id === booking.id ? cancelledBooking : b));
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(next));
    const avail = readCachedAvailableRides().map(r =>
      r.id === booking.rideId
        ? { ...r, availableSeats: Math.min(r.totalSeats, r.availableSeats + booking.seatsBooked) }
        : r
    );
    localStorage.setItem('ab_pooling_available_rides', JSON.stringify(avail));
  } catch { }
  notifyPoolingUpdated('booking_cancelled', cancelledBooking);

  const runCancel = async (): Promise<PoolingBooking | null> => {
    let targetId = booking.id;
    const inFlightCreate = pendingOptimisticBookingPromises.get(booking.id);
    if (inFlightCreate) {
      const created = await inFlightCreate;
      if (!created?.id) return null;
      targetId = created.id;
    }
    const { booking: realCancelled } = await cancelPoolingBooking(targetId);
    if (targetId !== booking.id) {
      try {
        const next = readCachedCustomerPoolingBookings().map(b =>
          b.id === booking.id || b.id === realCancelled.id ? realCancelled : b
        );
        localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(next));
      } catch { }
      notifyPoolingUpdated('booking_cancelled', realCancelled);
    }
    return realCancelled;
  };

  const done = runCancel().catch((err: any) => {
    const errMsg = err?.response?.data?.message || err?.message || 'Could not cancel booking.';
    try {
      sessionStorage.setItem('ab_pooling_booking_error', errMsg);
      const restored = readCachedCustomerPoolingBookings().map(b =>
        b.id === booking.id ? booking : b
      );
      localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(restored));
      if (previousAvailRaw !== null) {
        localStorage.setItem('ab_pooling_available_rides', previousAvailRaw);
      }
    } catch { }
    notifyPoolingUpdated('booking_cancel_rollback', { id: booking.id, message: errMsg });
    return null;
  });

  return { cancelledBooking, done };
}

export const getCustomerPoolingBookings = async (): Promise<PoolingBooking[]> => {
  const { data } = await withRetry(() => axios.get(`${API_URL}/pooling/customer-bookings`, {
    headers: getAuthHeaders(),
    timeout: 10000,
  }));
  const serverBookings = Array.isArray(data?.bookings) ? (data.bookings as PoolingBooking[]) : [];
  const pending = Array.from(pendingOptimisticBookings.values());
  const bookings = [...pending, ...serverBookings];
  try {
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(bookings));
  } catch { }
  return bookings;
};

/** Rates the host of a finished ride, or notes that the ride never happened. Returns what changed on the booking. */
export async function ratePoolingBooking(
  bookingId: string,
  answer: { rating: number } | { skipped: true },
): Promise<Pick<PoolingBooking, 'rated' | 'rating' | 'ratingSkipped'>> {
  const stars = await postRating(`${API_URL}/pooling/bookings/${encodeURIComponent(bookingId)}/rate`, answer);
  const change = stars ? { rated: true, rating: stars, ratingSkipped: false } : { ratingSkipped: true };
  try {
    const next = readCachedCustomerPoolingBookings().map(b => (b.id === bookingId ? { ...b, ...change } : b));
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(next));
  } catch { }
  notifyPoolingUpdated('ride_rated', { id: bookingId });
  return change;
}

/** Pass the chat that is on screen, so nobody is alerted about messages they are already reading. */
export const getPoolingChats = async (openThreadId = ''): Promise<PoolingChatThread[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/chats`, {
    ...(openThreadId ? { params: { open: openThreadId } } : {}),
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  const threads = Array.isArray(data?.threads) ? (data.threads as PoolingChatThread[]) : [];
  try {
    localStorage.setItem('ab_pooling_chats', JSON.stringify(threads));
  } catch { }
  return threads;
};

export const openPoolingChatThread = async (rideId: string, participantId?: string): Promise<PoolingChatThread | null> => {
  let name = '';
  try {
    const profile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    name = profile.name || user.name || '';
  } catch { }
  const { data } = await axios.get(`${API_URL}/pooling/chats/${encodeURIComponent(rideId)}`, {
    params: { ...(participantId ? { participantId } : {}), ...(name ? { name } : {}) },
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  return data?.thread || null;
};

export type PoolingReportReason = 'harassment' | 'unsafe' | 'fake' | 'money' | 'other';

const chatSafetyAction = async (thread: PoolingChatThread, action: string, body: object = {}): Promise<PoolingChatThread> => {
  const { data } = await axios.post(
    `${API_URL}/pooling/chats/${encodeURIComponent(thread.rideId)}/${action}`,
    { ...body, threadId: thread.id, participantId: thread.passengerUserId },
    { headers: getAuthHeaders(), timeout: 10000 }
  );
  return data.thread as PoolingChatThread;
};

export const blockPoolingPeer = (thread: PoolingChatThread) => chatSafetyAction(thread, 'block');
export const unblockPoolingPeer = (thread: PoolingChatThread) => chatSafetyAction(thread, 'unblock');
export const reportPoolingPeer = (thread: PoolingChatThread, reason: PoolingReportReason, note: string) =>
  chatSafetyAction(thread, 'report', { reason, note });

export const sendPoolingChatMessage = async (
  rideId: string,
  text: string,
  options?: { threadId?: string; participantId?: string }
): Promise<PoolingChatThread> => {
  let senderName = '';
  try {
    const profile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    senderName = profile.name || user.name || user.email?.split('@')[0] || '';
  } catch { }
  const { data } = await axios.post(
    `${API_URL}/pooling/chats/${encodeURIComponent(rideId)}/messages`,
    { text, senderName, ...options },
    { headers: getAuthHeaders(), timeout: 10000 }
  );
  if (!data?.success || !data.thread) {
    throw new Error(data?.message || 'Failed to send message');
  }
  return data.thread as PoolingChatThread;
};

export const EXPLORE_MODE_KEY = 'ab_explore_mode';

export function getExploreMode(): 'rentals' | 'pooling' {
  try {
    const val = sessionStorage.getItem(EXPLORE_MODE_KEY) || localStorage.getItem(EXPLORE_MODE_KEY);
    return val === 'rentals' ? 'rentals' : 'pooling';
  } catch {
    return 'pooling';
  }
}

export function setExploreMode(mode: 'rentals' | 'pooling') {
  try {
    sessionStorage.setItem(EXPLORE_MODE_KEY, mode);
    localStorage.setItem(EXPLORE_MODE_KEY, mode);
    window.dispatchEvent(new CustomEvent('ab_explore_mode_sync', { detail: { mode } }));
  } catch { }
}
