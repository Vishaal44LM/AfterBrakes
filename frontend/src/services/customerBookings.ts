import axios from 'axios';
import type { Car } from '../components/explore/CarCard';
import { deduplicateBookings } from '../components/customer/TripRatingModal';
import { withRetry } from '../utils/retry';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const FRESH_FOR_MS = 30_000;
const bookingEvents = 'ab_customer_bookings';

export interface Booking {
  id: string;
  bookingReference?: string;
  car: Car;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  durationDays: number;
  estimatedTotal: number;
  status: string;
  paymentStatus?: 'PAID' | 'PENDING' | 'FAILED';
  bookingDate: string;
  customerName?: string;
  customerEmail?: string;
  renterName?: string;
  renterEmail?: string;
  rated?: boolean;
  rating?: number;
  /** The customer said this trip never happened. */
  ratingSkipped?: boolean;
  dealerPhone?: string;
  dealerEmail?: string;
  dealerName?: string;
  dealerAddress?: string;
  dealerUpiId?: string;
}

export function readCachedBookings(): Booking[] {
  try {
    const email = localStorage.getItem('auth_email')?.trim().toLowerCase();
    if (!email) return [];
    const saved: Booking[] = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    return deduplicateBookings(saved.filter(booking => (booking.customerEmail || booking.renterEmail)?.trim().toLowerCase() === email));
  } catch {
    return [];
  }
}

export function sameReservation(left: Booking, right: Booking) {
  return left.id === right.id || Boolean(left.bookingReference && left.bookingReference === right.bookingReference)
    || (left.car?.id === right.car?.id && left.startDate === right.startDate && left.endDate === right.endDate
      && left.startTime === right.startTime && left.endTime === right.endTime);
}

function activeAccount() {
  return localStorage.getItem('auth_email')?.trim().toLowerCase() || '';
}

function snapshotKey(account: string) {
  return `ab_bookings_checked:${account}`;
}

function checkedAt(account: string) {
  return Number(localStorage.getItem(snapshotKey(account)) || 0);
}

export function knownCustomerBookings() {
  return Boolean(checkedAt(activeAccount())) || readCachedBookings().length > 0;
}

let inFlight: { token: string; signal: AbortController; promise: Promise<void> } | undefined;

export function notifyBookingChange() {
  inFlight?.signal.abort();
  inFlight = undefined;
  const account = activeAccount();
  if (account && checkedAt(account)) localStorage.setItem(snapshotKey(account), '1');
  window.dispatchEvent(new Event(bookingEvents));
}

export function subscribeToBookings(listener: () => void) {
  window.addEventListener(bookingEvents, listener);
  return () => window.removeEventListener(bookingEvents, listener);
}

function readAllSaved(): Booking[] {
  try {
    const saved = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveAll(bookings: Booking[]) {
  try {
    localStorage.setItem('ab_bookings', JSON.stringify(bookings));
  } catch {
    // The phone's storage for the app is full: keep the bookings and leave out photos stored as text.
    const light = bookings.map(item => (item.car?.photos ? { ...item, car: { ...item.car, photos: item.car.photos.filter(photo => !photo.startsWith('data:')) } } : item));
    localStorage.setItem('ab_bookings', JSON.stringify(light));
  }
}

export function loadCustomerBookings(force = false) {
  const token = localStorage.getItem('token');
  const account = activeAccount();
  if (!token || !account) return Promise.resolve();
  if (inFlight?.token === token) return inFlight.promise;
  if (!force && Date.now() - checkedAt(account) < FRESH_FOR_MS) return Promise.resolve();

  inFlight?.signal.abort();
  const request = new AbortController();
  const promise = withRetry(() => axios.get(`${API_URL}/dealer/customer/bookings`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15_000,
    signal: request.signal,
  }), request.signal).then(({ data }) => {
    if (request.signal.aborted || localStorage.getItem('token') !== token || activeAccount() !== account) return;
    if (!Array.isArray(data?.bookings)) throw new Error('Invalid booking response');
    const server: Booking[] = data.bookings;
    const cached = readCachedBookings();
    const visible = server.filter(booking => booking.status?.toUpperCase() !== 'CANCELLED').map(booking => {
      const local = cached.find(item => sameReservation(item, booking));
      return local ? { ...local, ...booking, car: { ...local.car, ...booking.car }, rated: booking.rated || local.rated } : booking;
    });
    const merged = deduplicateBookings([...visible, ...cached.filter(item => !server.some(booking => sameReservation(item, booking)))]);
    const all = readAllSaved();
    const otherAccounts = all.filter(item => (item.customerEmail || item.renterEmail)?.trim().toLowerCase() !== account);
    saveAll([...merged, ...otherAccounts]);
    localStorage.setItem(snapshotKey(account), String(Date.now()));
    window.dispatchEvent(new Event(bookingEvents));
  }).catch(error => {
    if (!request.signal.aborted) throw error;
  }).finally(() => {
    if (inFlight?.signal === request) inFlight = undefined;
  });
  inFlight = { token, signal: request, promise };
  return promise;
}
