import { prisma } from './prisma';

export const usesMarketplaceDatabase = Boolean(process.env.DATABASE_URL);
type RecordScope = 'dealer' | 'vehicle' | 'booking' | 'pooling_profile' | 'pooling_ride' | 'pooling_booking' | 'pooling_chat' | 'pooling_blocked' | 'account_phone' | 'account_university_email' | `wishlist:${string}`;
export type MarketplaceRecord = { scope: RecordScope; id: string; data: object };
export type MarketplaceChange = { scope: RecordScope; id: string; data: object | null };

let ready: Promise<void> | undefined;

function ensureTable() {
  ready ??= (async () => {
    const [table] = await prisma.$queryRaw<{ name: string | null }[]>`SELECT to_regclass('"MarketplaceRecord"')::text AS name`;
    if (!table?.name) {
      // Existing deployments provision their Prisma schema with db push.
      await prisma.$executeRaw`
        CREATE TABLE IF NOT EXISTS "MarketplaceRecord" (
          scope TEXT NOT NULL, id TEXT NOT NULL, data JSONB NOT NULL, PRIMARY KEY (scope, id)
        )
      `;
    }
  })().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function readMarketplaceRecords() {
  await ensureTable();
  return prisma.$queryRaw<MarketplaceRecord[]>`SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope IN ('dealer', 'vehicle', 'booking')`;
}

export async function readPoolingRecords() {
  await ensureTable();
  return prisma.$queryRaw<MarketplaceRecord[]>`SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope IN ('pooling_profile', 'pooling_ride', 'pooling_booking', 'pooling_chat', 'pooling_blocked', 'account_phone', 'account_university_email')`;
}

export async function readLegacyMarketplaceRecords(): Promise<MarketplaceRecord[]> {
  const [dealers, vehicles, bookings] = await Promise.all([
    prisma.dealer.findMany().catch(() => []),
    prisma.vehicle.findMany().catch(() => []),
    prisma.booking.findMany().catch(() => []),
  ]);
  return [
    ...dealers.map(data => ({ scope: 'dealer' as const, id: data.id, data })),
    ...vehicles.map(data => ({ scope: 'vehicle' as const, id: data.id, data })),
    ...bookings.map(data => ({ scope: 'booking' as const, id: data.id, data })),
  ];
}

export async function readWishlistRecords(scope: `wishlist:${string}`) {
  await ensureTable();
  return prisma.$queryRaw<MarketplaceRecord[]>`SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope = ${scope}`;
}

export async function deleteWishlistRecords(scope: `wishlist:${string}`) {
  await ensureTable();
  await prisma.$executeRaw`DELETE FROM "MarketplaceRecord" WHERE scope = ${scope}`;
}

export async function seedMarketplaceRecords(records: MarketplaceRecord[]) {
  if (!records.length) return;
  await ensureTable();
  await prisma.$executeRaw`INSERT INTO "MarketplaceRecord" (scope, id, data)
    SELECT scope, id, data FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS record(scope TEXT, id TEXT, data JSONB)
    ON CONFLICT (scope, id) DO NOTHING`;
}

export async function writeMarketplaceChanges(changes: MarketplaceChange[]) {
  if (!changes.length) return;
  await ensureTable();
  await prisma.$transaction(async db => {
    const updates = changes.filter(change => change.data);
    const removals = changes.filter(change => !change.data);
    if (updates.length) await db.$executeRaw`INSERT INTO "MarketplaceRecord" (scope, id, data)
      SELECT scope, id, data FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS record(scope TEXT, id TEXT, data JSONB)
      ON CONFLICT (scope, id) DO UPDATE SET data = EXCLUDED.data`;
    if (removals.length) await db.$executeRaw`DELETE FROM "MarketplaceRecord" AS entry
      USING jsonb_to_recordset(${JSON.stringify(removals)}::jsonb) AS record(scope TEXT, id TEXT)
      WHERE entry.scope = record.scope AND entry.id = record.id`;
  });
}

export async function updateMarketplaceVehicle<V extends object, B>(
  vehicleId: string,
  apply: (vehicle: V | undefined, bookings: B[]) => { vehicle?: V; status?: number; message?: string },
) {
  await ensureTable();
  return prisma.$transaction(async db => {
    // Serialize schedule edits with checkout for this vehicle.
    await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${vehicleId}))::text`;
    const rows = await db.$queryRaw<{ scope: string; data: object }[]>`SELECT scope, data FROM "MarketplaceRecord"
      WHERE (scope = 'vehicle' AND id = ${vehicleId}) OR (scope = 'booking' AND data->>'vehicleId' = ${vehicleId})`;
    const result = apply(rows.find(row => row.scope === 'vehicle')?.data as V | undefined,
      rows.filter(row => row.scope === 'booking').map(row => row.data as B));
    if (result.vehicle) {
      await db.$executeRaw`UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.vehicle)}::jsonb
        WHERE scope = 'vehicle' AND id = ${vehicleId}`;
    }
    return result;
  });
}

export async function reserveMarketplaceVehicle<T extends { id: string }>(
  vehicleId: string,
  bookingId: string,
  decide: (bookings: T[], vehicle: object | undefined) => { booking?: T; error?: string },
) {
  await ensureTable();
  return prisma.$transaction(async db => {
    await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${vehicleId}))::text`;
    const rows = await db.$queryRaw<{ scope: string; data: object }[]>`SELECT scope, data FROM "MarketplaceRecord"
      WHERE (scope = 'booking' AND (data->>'vehicleId' = ${vehicleId} OR id = ${bookingId})) OR (scope = 'vehicle' AND id = ${vehicleId})`;
    const result = decide(rows.filter(row => row.scope === 'booking').map(row => row.data as T), rows.find(row => row.scope === 'vehicle')?.data);
    if (result.booking && !rows.some(row => row.scope === 'booking' && (row.data as T).id === bookingId)) {
      const inserted = await db.$executeRaw`INSERT INTO "MarketplaceRecord" (scope, id, data) VALUES ('booking', ${bookingId}, ${JSON.stringify(result.booking)}::jsonb)
        ON CONFLICT (scope, id) DO NOTHING`;
      if (!inserted) return { error: 'Booking reference already exists.' };
    }
    return result;
  });
}

export async function reservePoolingRideSeats<R extends { id: string; availableSeats: number }, B extends { id: string }>(
  rideId: string,
  bookingId: string,
  decide: (ride: R | undefined) => { ride?: R; booking?: B; error?: string },
) {
  await ensureTable();
  return prisma.$transaction(
    async db => {
      await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${rideId}))::text`;
      const rows = await db.$queryRaw<{ scope: string; data: object }[]>`SELECT scope, data FROM "MarketplaceRecord"
        WHERE (scope = 'pooling_ride' AND id = ${rideId}) OR (scope = 'pooling_booking' AND id = ${bookingId})`;
      const ride = rows.find(row => row.scope === 'pooling_ride')?.data as R | undefined;
      const result = decide(ride);
      if (result.ride && result.booking) {
        await db.$executeRaw`UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.ride)}::jsonb
          WHERE scope = 'pooling_ride' AND id = ${rideId}`;
        await db.$executeRaw`INSERT INTO "MarketplaceRecord" (scope, id, data) VALUES ('pooling_booking', ${bookingId}, ${JSON.stringify(result.booking)}::jsonb)
          ON CONFLICT (scope, id) DO NOTHING`;
      }
      return result;
    },
    { maxWait: 3000, timeout: 6000 }
  );
}
