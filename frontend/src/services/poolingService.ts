import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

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
  createdAt?: string;
  updatedAt?: string;
}

export interface PoolingRide {
  id: string;
  hostUserId: string;
  hostEmail?: string;
  hostName: string;
  hostPhone: string;
  collegeName: string;
  vehicleType: 'car' | 'bike' | 'scooty';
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
  passengerPhone?: string;
  seatsBooked: number;
  pricePerSeat: number;
  totalAmount: number;
  from: string;
  to: string;
  date: string;
  time: string;
  collegeName: string;
  vehicleType: 'car' | 'bike' | 'scooty';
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
  } catch {}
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

export const getPoolingProfile = async (): Promise<{
  hasProfile: boolean;
  profile: PoolingProfile | null;
  prefill?: { phone?: string; universityEmail?: string };
}> => {
  try {
    const { data } = await axios.get(`${API_URL}/pooling/profile`, {
      headers: getAuthHeaders(),
      timeout: 10000,
    });
    const prefill = data?.prefill as { phone?: string; universityEmail?: string } | undefined;
    if (prefill?.phone && !getSavedAccountPhone()) {
      syncAccountFieldsLocally({ phone: prefill.phone });
    }
    if (prefill?.universityEmail && !getSavedUniversityEmail()) {
      syncAccountFieldsLocally({ universityEmail: prefill.universityEmail });
    }
    if (data?.profile) {
      localStorage.setItem('ab_pooling_profile', JSON.stringify(data.profile));
      const p = data.profile as PoolingProfile;
      if (p.phone || p.universityEmail) {
        syncAccountFieldsLocally({
          ...(p.phone ? { phone: p.phone } : {}),
          ...(p.universityEmail ? { universityEmail: p.universityEmail } : {}),
        });
      }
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
    } catch {}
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
  const rides = (Array.isArray(data?.rides) ? (data.rides as PoolingRide[]) : []).filter(
    r => r.status === 'ACTIVE' && !isPoolingRideExpired(r.date, r.time)
  );
  recentMyRides = rides;
  myRidesLoaded = true;
  try {
    localStorage.setItem('ab_my_pooling_rides', JSON.stringify(rides));
  } catch {}
  return rides;
};

export const createPoolingRide = async (payload: {
  from: string;
  to: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  date: string;
  time: string;
  vehicleType: 'car' | 'bike' | 'scooty';
  mileageKmpl?: number;
  rcNumber: string;
  totalSeats: number;
  pricePerSeat: number;
}): Promise<PoolingRide> => {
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
  } catch {}
  notifyPoolingUpdated('ride_created', ride);
  return ride;
};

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
    } catch {}
    notifyPoolingUpdated('ride_deleted', { id: rideId });
  }
  return data?.success === true;
};

export function notifyPoolingUpdated(type: string, payload?: unknown) {
  try {
    sessionStorage.removeItem('explore_cached_pool_rides');
    localStorage.removeItem('explore_cached_pool_rides');
  } catch {}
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

function syncAccountFieldsLocally(fields: { phone?: string; universityEmail?: string; name?: string }) {
  try {
    const patch: Record<string, string> = {};
    if (fields.phone?.trim()) patch.phone = fields.phone.trim();
    if (fields.universityEmail?.trim()) patch.universityEmail = fields.universityEmail.trim().toLowerCase();
    if (fields.name?.trim()) patch.name = fields.name.trim();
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
  } catch {}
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
  } catch {}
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
  } catch {}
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
    ).catch(() => {});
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
    ).catch(() => {});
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
  const rides = (Array.isArray(data?.rides) ? (data.rides as PoolingRide[]) : []).filter(
    r => r.status === 'ACTIVE' && r.availableSeats > 0 && !isPoolingRideExpired(r.date, r.time)
  );
  if (!params.from && !params.to && !params.date) {
    try {
      localStorage.setItem('ab_pooling_available_rides', JSON.stringify(rides));
    } catch {}
  }
  return rides;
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
  }
): Promise<{ booking: PoolingBooking; ride: PoolingRide }> => {
  let passengerName = 'Student';
  let passengerPhone = String(points?.passengerPhone || '').trim();
  let passengerUniversityEmail = String(points?.passengerUniversityEmail || '').trim().toLowerCase();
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
  } catch {}

  const { data } = await axios.post(
    `${API_URL}/pooling/rides/${encodeURIComponent(rideId)}/book`,
    {
      seats,
      passengerName,
      passengerPhone,
      ...(isValidUniversityEmail(passengerUniversityEmail) ? { passengerUniversityEmail } : {}),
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
  try {
    const existing = readCachedCustomerPoolingBookings().filter(b => b.id !== booking.id);
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify([booking, ...existing]));
  } catch {}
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
  } catch {}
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

export const getCustomerPoolingBookings = async (): Promise<PoolingBooking[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/customer-bookings`, {
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  const bookings = Array.isArray(data?.bookings) ? (data.bookings as PoolingBooking[]) : [];
  try {
    localStorage.setItem('ab_customer_pooling_bookings', JSON.stringify(bookings));
  } catch {}
  return bookings;
};

export const getPoolingChats = async (): Promise<PoolingChatThread[]> => {
  const { data } = await axios.get(`${API_URL}/pooling/chats`, {
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  const threads = Array.isArray(data?.threads) ? (data.threads as PoolingChatThread[]) : [];
  try {
    localStorage.setItem('ab_pooling_chats', JSON.stringify(threads));
  } catch {}
  return threads;
};

export const openPoolingChatThread = async (rideId: string, participantId?: string): Promise<PoolingChatThread | null> => {
  let name = '';
  try {
    const profile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    name = profile.name || user.name || '';
  } catch {}
  const { data } = await axios.get(`${API_URL}/pooling/chats/${encodeURIComponent(rideId)}`, {
    params: { ...(participantId ? { participantId } : {}), ...(name ? { name } : {}) },
    headers: getAuthHeaders(),
    timeout: 10000,
  });
  return data?.thread || null;
};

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
  } catch {}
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
  } catch {}
}
