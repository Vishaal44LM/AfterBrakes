import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { prisma } from './prisma';
import { deleteSingleMarketplaceRecord, upsertSingleMarketplaceRecord, usesMarketplaceDatabase } from './marketplaceRecords';

/** One phone that allowed notifications in the Android app or the iPhone Home Screen app. */
interface PushSubscriptionRecord {
  userId: string;
  email: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
}

export interface PushMessage {
  title: string;
  body: string;
  path: string;
  /** A newer notification with the same tag replaces the older one. */
  tag: string;
  /** How long to keep trying a phone that is switched off, in seconds. 6 hours unless set. */
  ttl?: number;
}

const MAX_PHONES_PER_USER = 5;
/** The address comes from the user's browser, so only the real push services are ever contacted. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

const localSubscriptions = new Map<string, PushSubscriptionRecord>();
let vapidKeys: Promise<{ publicKey: string; privateKey: string }> | undefined;

const cleanEmail = (email?: string) => String(email || '').trim().toLowerCase();
const recordId = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex');

function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some(host => host.test(url.hostname));
  } catch {
    return false;
  }
}

/** The app's own signing keys. They are made once and kept in the database, so nobody has to copy them around. */
function getVapidKeys() {
  vapidKeys ??= (async () => {
    const fresh = webpush.generateVAPIDKeys();
    if (!usesMarketplaceDatabase) return fresh;
    await prisma.$executeRaw`
      INSERT INTO "MarketplaceRecord" (scope, id, data) VALUES ('push_keys', 'vapid', ${JSON.stringify(fresh)}::jsonb)
      ON CONFLICT (scope, id) DO NOTHING`;
    const [row] = await prisma.$queryRaw<{ data: typeof fresh }[]>`
      SELECT data FROM "MarketplaceRecord" WHERE scope = 'push_keys' AND id = 'vapid'`;
    return row?.data ?? fresh;
  })().catch(error => {
    vapidKeys = undefined;
    throw error;
  });
  return vapidKeys;
}

export const getPushPublicKey = async () => (await getVapidKeys()).publicKey;

async function findSubscriptions(userId: string, email: string): Promise<PushSubscriptionRecord[]> {
  if (!userId && !email) return [];
  const mine = (s: PushSubscriptionRecord) => Boolean((email && s.email === email) || (userId && s.userId === userId));
  const found = usesMarketplaceDatabase
    ? (await prisma.$queryRaw<{ data: PushSubscriptionRecord }[]>`
        SELECT data FROM "MarketplaceRecord" WHERE scope = 'push_subscription'
          AND ((${email} <> '' AND data->>'email' = ${email}) OR (${userId} <> '' AND data->>'userId' = ${userId}))`
      ).map(row => row.data)
    : [...localSubscriptions.values()].filter(mine);
  return found.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function removePushSubscription(endpoint: string) {
  const id = recordId(endpoint);
  localSubscriptions.delete(id);
  if (usesMarketplaceDatabase) await deleteSingleMarketplaceRecord('push_subscription', id);
}

/** Returns false when the browser sent something that is not a push subscription. */
export async function savePushSubscription(userId: string, email: string, subscription: any): Promise<boolean> {
  const endpoint = String(subscription?.endpoint || '');
  const p256dh = String(subscription?.keys?.p256dh || '');
  const auth = String(subscription?.keys?.auth || '');
  if (endpoint.length > 1000 || !isPushEndpoint(endpoint)) return false;
  if (!/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{16,32}=*$/.test(auth)) return false;

  // The same phone keeps one record, so signing in with another account moves it to that account.
  const record: PushSubscriptionRecord = {
    userId, email: cleanEmail(email), endpoint, keys: { p256dh, auth }, createdAt: new Date().toISOString(),
  };
  if (usesMarketplaceDatabase) await upsertSingleMarketplaceRecord('push_subscription', recordId(endpoint), record);
  else localSubscriptions.set(recordId(endpoint), record);
  for (const old of (await findSubscriptions(userId, record.email)).slice(MAX_PHONES_PER_USER)) {
    await removePushSubscription(old.endpoint);
  }
  return true;
}

export async function removePushSubscriptionsFor(userId?: string, email?: string) {
  for (const s of await findSubscriptions(userId || '', cleanEmail(email))) await removePushSubscription(s.endpoint);
}

/**
 * Sends a notification to the person's phones.
 * Returns true if at least one phone accepted it. When it returns false, the caller sends an email instead.
 */
export async function pushToUser(person: { userId?: string; email?: string }, { ttl = 6 * 60 * 60, ...message }: PushMessage): Promise<boolean> {
  try {
    const subscriptions = await findSubscriptions(person.userId || '', cleanEmail(person.email));
    if (!subscriptions.length) return false;
    const vapidDetails = { subject: 'mailto:contact@afterbrakes.in', ...(await getVapidKeys()) };
    const payload = JSON.stringify(message);
    const results = await Promise.all(subscriptions.map(async ({ endpoint, keys }) => {
      try {
        await webpush.sendNotification({ endpoint, keys }, payload, { vapidDetails, TTL: ttl, urgency: 'high', timeout: 5000 });
        return true;
      } catch (error: any) {
        // 404 and 410 mean the app was removed or notifications were turned off on that phone.
        if (error?.statusCode === 404 || error?.statusCode === 410) await removePushSubscription(endpoint).catch(() => {});
        else console.error('[Push] Not delivered:', error?.statusCode || error?.message || error);
        return false;
      }
    }));
    return results.some(Boolean);
  } catch (error: any) {
    console.error('[Push] Failed:', error?.message || error);
    return false;
  }
}
