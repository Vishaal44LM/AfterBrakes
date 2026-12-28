import type { InMemoryBooking, InMemoryDealer } from '../routes/dealer.routes';
import { formatTripTime, plain, sendRentalConfirmedEmail, sendRentalShopEmail, sendShopCancelledEmail } from './email';
import { pushToUser } from './push';
import type { PushMessage } from './push';
import { rentalBoundary } from './rentalDates';

const MAX_ALERTS_PER_CUSTOMER_AND_SHOP = 10;
const alertCounts = new Map<string, number>();
/** A booking matters for days, so a phone that is switched off still gets the alert when it is back on. */
const THREE_DAYS = 3 * 24 * 60 * 60;

type Shop = Pick<InMemoryDealer, 'id' | 'userId' | 'email' | 'businessName' | 'phone' | 'fullAddress'>;
type Person = { userId?: string; email?: string };

/** True while a booking still matters to someone: not cancelled, and not over yet. */
export const isOpenBooking = (booking: InMemoryBooking) =>
  booking.status !== 'CANCELLED' && rentalBoundary(booking.endDate, booking.endTime, true) > Date.now();

const when = (date: string, time?: string) => formatTripTime(date.slice(0, 10), time || '').replace(/, $/, '');

function describe(booking: InMemoryBooking) {
  const vehicle = booking.vehicleSnapshot as { manufacturer?: string; model?: string } | undefined;
  return {
    vehicle: plain(`${vehicle?.manufacturer || ''} ${vehicle?.model || ''}`).slice(0, 60) || 'Your rental',
    customer: plain(booking.customerName).slice(0, 60) || 'A customer',
    from: when(booking.startDate, booking.startTime),
    to: when(booking.endDate, booking.endTime),
  };
}

/** A notification on the phones that have the app, otherwise an email. Runs in the background and never fails the request. */
function tell(person: Person, message: Omit<PushMessage, 'ttl'>, email: (toEmail: string) => Promise<unknown>) {
  void pushToUser(person, { ...message, ttl: THREE_DAYS }).then(async pushed => {
    if (pushed) return;
    const toEmail = String(person.email || '').trim();
    if (toEmail) await email(toEmail);
    else console.warn(`[Rentals] No way to reach anyone about ${message.tag}`);
  }).catch(error => console.error('[Rentals] Alert failed:', error?.message || error));
}

/** Booking and cancelling over and over must not flood anyone. */
function overLimit(booking: InMemoryBooking) {
  const key = `${new Date().toISOString().slice(0, 10)}:${booking.dealerId}:${booking.customerEmail || booking.userId}`;
  const sent = alertCounts.get(key) || 0;
  if (sent >= MAX_ALERTS_PER_CUSTOMER_AND_SHOP) return true;
  if (alertCounts.size > 5000) alertCounts.clear();
  alertCounts.set(key, sent + 1);
  return false;
}

function tellShop(event: 'booked' | 'cancelled', booking: InMemoryBooking, shop?: Shop) {
  const { vehicle, customer, from, to } = describe(booking);
  const booked = event === 'booked';
  const shopName = plain(shop?.businessName || booking.dealerName).slice(0, 60) || 'your shop';
  // A shop can have branches. The link opens the one this booking belongs to.
  const path = `/dealer/dashboard?tab=bookings&branch=${encodeURIComponent(booking.dealerId)}`;
  tell({ userId: shop?.userId, email: shop?.email || booking.dealerEmail }, {
    title: `${booked ? 'New booking' : 'Booking cancelled'}: ${vehicle}`,
    body: booked
      ? `${customer}, ${from} to ${to}\n${booking.hasDelivery ? 'Doorstep delivery' : `Pickup at ${shopName}`}`
      : `${customer}, ${from} to ${to}\nThese dates are open again`,
    path,
    tag: `rental-shop-${booking.id}`,
  }, toEmail => sendRentalShopEmail({
    toEmail,
    event,
    path,
    customer,
    vehicle,
    from,
    to,
    phone: booking.customerPhone,
    handover: booking.hasDelivery ? `Deliver to ${booking.deliveryAddress || 'the customer'}` : `Pickup at ${shopName}`,
    total: booking.estimatedTotal,
    deposit: booking.depositAmount,
  }));
}

/** A new booking: the shop hears about it, and the customer gets a confirmation. */
export function alertRentalBooked(booking: InMemoryBooking, bookingId: string, shop?: Shop) {
  if (overLimit(booking)) return;
  tellShop('booked', booking, shop);

  const { vehicle, from, to } = describe(booking);
  const shopName = plain(shop?.businessName || booking.dealerName).slice(0, 60) || 'the shop';
  tell({ userId: booking.userId, email: booking.customerEmail }, {
    title: `Booking confirmed: ${vehicle}`,
    body: `${from} to ${to}\n${booking.hasDelivery ? `${shopName} will deliver it to you` : `Pick it up at ${shopName}`}`,
    path: '/bookings',
    tag: `rental-${booking.id}`,
  }, toEmail => sendRentalConfirmedEmail({
    toEmail,
    bookingId,
    vehicle,
    shopName,
    shopPhone: shop?.phone || booking.dealerPhone,
    place: (booking.hasDelivery ? booking.deliveryAddress : shop?.fullAddress || booking.dealerAddress) || '',
    delivery: booking.hasDelivery,
    from,
    to,
    total: booking.estimatedTotal,
    deposit: booking.depositAmount,
  }));
}

/** The customer cancelled, or deleted their account. */
export function alertRentalCancelled(booking: InMemoryBooking, shop?: Shop) {
  if (isOpenBooking(booking) && !overLimit(booking)) tellShop('cancelled', booking, shop);
}

/** The shop or branch was deleted, so this customer must not turn up for a vehicle that is not there. */
export function alertShopClosed(booking: InMemoryBooking) {
  if (!isOpenBooking(booking)) return;
  const { vehicle, from, to } = describe(booking);
  const shopName = plain(booking.dealerName).slice(0, 60) || 'The shop';
  tell({ userId: booking.userId, email: booking.customerEmail }, {
    title: `Booking cancelled: ${vehicle}`,
    body: `${shopName} is no longer on After Brakes\n${from} to ${to}`,
    path: '/explore',
    tag: `rental-${booking.id}`,
  }, toEmail => sendShopCancelledEmail({ toEmail, vehicle, shopName, shopPhone: booking.dealerPhone, from, to }));
}
