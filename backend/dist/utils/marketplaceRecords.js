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
Object.defineProperty(exports, "__esModule", { value: true });
exports.usesMarketplaceDatabase = void 0;
exports.readMarketplaceRecords = readMarketplaceRecords;
exports.readPoolingRecords = readPoolingRecords;
exports.readPoolingRidesOnly = readPoolingRidesOnly;
exports.upsertSingleMarketplaceRecord = upsertSingleMarketplaceRecord;
exports.deleteSingleMarketplaceRecord = deleteSingleMarketplaceRecord;
exports.readLegacyMarketplaceRecords = readLegacyMarketplaceRecords;
exports.readWishlistRecords = readWishlistRecords;
exports.deleteWishlistRecords = deleteWishlistRecords;
exports.seedMarketplaceRecords = seedMarketplaceRecords;
exports.writeMarketplaceChanges = writeMarketplaceChanges;
exports.updateMarketplaceVehicle = updateMarketplaceVehicle;
exports.reserveMarketplaceVehicle = reserveMarketplaceVehicle;
exports.reservePoolingRideSeats = reservePoolingRideSeats;
exports.cancelPoolingBookingRecord = cancelPoolingBookingRecord;
const prisma_1 = require("./prisma");
exports.usesMarketplaceDatabase = Boolean(process.env.DATABASE_URL);
let ready;
function ensureTable() {
    ready !== null && ready !== void 0 ? ready : (ready = (() => __awaiter(this, void 0, void 0, function* () {
        const [table] = yield prisma_1.prisma.$queryRaw `SELECT to_regclass('"MarketplaceRecord"')::text AS name`;
        if (!(table === null || table === void 0 ? void 0 : table.name)) {
            // Existing deployments provision their Prisma schema with db push.
            yield prisma_1.prisma.$executeRaw `
        CREATE TABLE IF NOT EXISTS "MarketplaceRecord" (
          scope TEXT NOT NULL, id TEXT NOT NULL, data JSONB NOT NULL, PRIMARY KEY (scope, id)
        )
      `;
        }
    }))().catch(error => {
        ready = undefined;
        throw error;
    }));
    return ready;
}
function readMarketplaceRecords() {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$queryRaw `SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope IN ('dealer', 'vehicle', 'booking')`;
    });
}
function readPoolingRecords() {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$queryRaw `SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope IN ('pooling_profile', 'pooling_ride', 'pooling_booking', 'pooling_chat', 'pooling_blocked', 'pooling_alert', 'pooling_block', 'pooling_report', 'account_phone', 'account_university_email', 'account_student_profile')`;
    });
}
function readPoolingRidesOnly() {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$queryRaw `SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope = 'pooling_ride'`;
    });
}
function upsertSingleMarketplaceRecord(scope, id, data) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        yield prisma_1.prisma.$executeRaw `
    INSERT INTO "MarketplaceRecord" (scope, id, data)
    VALUES (${scope}, ${id}, ${JSON.stringify(data)}::jsonb)
    ON CONFLICT (scope, id) DO UPDATE SET data = EXCLUDED.data
  `;
    });
}
function deleteSingleMarketplaceRecord(scope, id) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        yield prisma_1.prisma.$executeRaw `DELETE FROM "MarketplaceRecord" WHERE scope = ${scope} AND id = ${id}`;
    });
}
function readLegacyMarketplaceRecords() {
    return __awaiter(this, void 0, void 0, function* () {
        const [dealers, vehicles, bookings] = yield Promise.all([
            prisma_1.prisma.dealer.findMany().catch(() => []),
            prisma_1.prisma.vehicle.findMany().catch(() => []),
            prisma_1.prisma.booking.findMany().catch(() => []),
        ]);
        return [
            ...dealers.map(data => ({ scope: 'dealer', id: data.id, data })),
            ...vehicles.map(data => ({ scope: 'vehicle', id: data.id, data })),
            ...bookings.map(data => ({ scope: 'booking', id: data.id, data })),
        ];
    });
}
function readWishlistRecords(scope) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$queryRaw `SELECT scope, id, data FROM "MarketplaceRecord" WHERE scope = ${scope}`;
    });
}
function deleteWishlistRecords(scope) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        yield prisma_1.prisma.$executeRaw `DELETE FROM "MarketplaceRecord" WHERE scope = ${scope}`;
    });
}
function seedMarketplaceRecords(records) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!records.length)
            return;
        yield ensureTable();
        yield prisma_1.prisma.$executeRaw `INSERT INTO "MarketplaceRecord" (scope, id, data)
    SELECT scope, id, data FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS record(scope TEXT, id TEXT, data JSONB)
    ON CONFLICT (scope, id) DO NOTHING`;
    });
}
function writeMarketplaceChanges(changes) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!changes.length)
            return;
        yield ensureTable();
        yield prisma_1.prisma.$transaction((db) => __awaiter(this, void 0, void 0, function* () {
            const updates = changes.filter(change => change.data);
            const removals = changes.filter(change => !change.data);
            if (updates.length)
                yield db.$executeRaw `INSERT INTO "MarketplaceRecord" (scope, id, data)
      SELECT scope, id, data FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS record(scope TEXT, id TEXT, data JSONB)
      ON CONFLICT (scope, id) DO UPDATE SET data = EXCLUDED.data`;
            if (removals.length)
                yield db.$executeRaw `DELETE FROM "MarketplaceRecord" AS entry
      USING jsonb_to_recordset(${JSON.stringify(removals)}::jsonb) AS record(scope TEXT, id TEXT)
      WHERE entry.scope = record.scope AND entry.id = record.id`;
        }));
    });
}
function updateMarketplaceVehicle(vehicleId, apply) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$transaction((db) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            // Serialize schedule edits with checkout for this vehicle.
            yield db.$queryRaw `SELECT pg_advisory_xact_lock(hashtext(${vehicleId}))::text`;
            const rows = yield db.$queryRaw `SELECT scope, data FROM "MarketplaceRecord"
      WHERE (scope = 'vehicle' AND id = ${vehicleId}) OR (scope = 'booking' AND data->>'vehicleId' = ${vehicleId})`;
            const result = apply((_a = rows.find(row => row.scope === 'vehicle')) === null || _a === void 0 ? void 0 : _a.data, rows.filter(row => row.scope === 'booking').map(row => row.data));
            if (result.vehicle) {
                yield db.$executeRaw `UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.vehicle)}::jsonb
        WHERE scope = 'vehicle' AND id = ${vehicleId}`;
            }
            return result;
        }));
    });
}
function reserveMarketplaceVehicle(vehicleId, bookingId, decide) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$transaction((db) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            var _b;
            const rows = yield db.$queryRaw `
      WITH _lk AS (SELECT pg_advisory_xact_lock(hashtext(${vehicleId})) AS l)
      SELECT m.scope, m.data FROM _lk
      LEFT JOIN "MarketplaceRecord" m
        ON (m.scope = 'booking' AND (m.data->>'vehicleId' = ${vehicleId} OR m.id = ${bookingId}))
        OR (m.scope = 'vehicle' AND m.id = ${vehicleId})
    `;
            const result = decide(rows.filter(row => row.scope === 'booking' && row.data).map(row => row.data), (_b = (_a = rows.find(row => row.scope === 'vehicle' && row.data)) === null || _a === void 0 ? void 0 : _a.data) !== null && _b !== void 0 ? _b : undefined);
            if (result.booking && !rows.some(row => { var _a; return row.scope === 'booking' && ((_a = row.data) === null || _a === void 0 ? void 0 : _a.id) === bookingId; })) {
                const inserted = yield db.$executeRaw `INSERT INTO "MarketplaceRecord" (scope, id, data) VALUES ('booking', ${bookingId}, ${JSON.stringify(result.booking)}::jsonb)
        ON CONFLICT (scope, id) DO NOTHING`;
                if (!inserted)
                    return { error: 'Booking reference already exists.' };
            }
            return result;
        }));
    });
}
function reservePoolingRideSeats(rideId, bookingId, decide) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$transaction((db) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const rows = yield db.$queryRaw `
        WITH _lk AS (SELECT pg_advisory_xact_lock(hashtext(${rideId})) AS l)
        SELECT m.scope, m.data FROM _lk
        LEFT JOIN "MarketplaceRecord" m
          ON (m.scope = 'pooling_ride' AND m.id = ${rideId})
          OR (m.scope = 'pooling_booking' AND m.id = ${bookingId})
      `;
            const ride = (_a = rows.find(row => row.scope === 'pooling_ride' && row.data)) === null || _a === void 0 ? void 0 : _a.data;
            const result = decide(ride);
            if (result.ride && result.booking) {
                yield db.$executeRaw `
          WITH upd AS (
            UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.ride)}::jsonb
            WHERE scope = 'pooling_ride' AND id = ${rideId}
          )
          INSERT INTO "MarketplaceRecord" (scope, id, data)
          VALUES ('pooling_booking', ${bookingId}, ${JSON.stringify(result.booking)}::jsonb)
          ON CONFLICT (scope, id) DO NOTHING
        `;
            }
            return result;
        }), { maxWait: 3000, timeout: 6000 });
    });
}
function cancelPoolingBookingRecord(bookingId, knownRideId, decide) {
    return __awaiter(this, void 0, void 0, function* () {
        yield ensureTable();
        return prisma_1.prisma.$transaction((db) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            let rideId = knownRideId;
            if (!rideId) {
                const lookup = yield db.$queryRaw `
          SELECT data->>'rideId' AS "rideId" FROM "MarketplaceRecord"
          WHERE scope = 'pooling_booking' AND id = ${bookingId}
        `;
                rideId = ((_a = lookup[0]) === null || _a === void 0 ? void 0 : _a.rideId) || undefined;
            }
            if (!rideId) {
                return { status: 404, error: 'Booking not found.' };
            }
            const rows = yield db.$queryRaw `
        WITH _lk AS (SELECT pg_advisory_xact_lock(hashtext(${rideId})) AS l)
        SELECT m.scope, m.data FROM _lk
        LEFT JOIN "MarketplaceRecord" m
          ON (m.scope = 'pooling_booking' AND m.id = ${bookingId})
          OR (m.scope = 'pooling_ride' AND m.id = ${rideId})
      `;
            const booking = (_b = rows.find(row => row.scope === 'pooling_booking' && row.data)) === null || _b === void 0 ? void 0 : _b.data;
            const ride = (_c = rows.find(row => row.scope === 'pooling_ride' && row.data)) === null || _c === void 0 ? void 0 : _c.data;
            const result = decide(booking, ride);
            if (result.booking) {
                if (result.ride) {
                    yield db.$executeRaw `
            WITH upd_booking AS (
              UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.booking)}::jsonb
              WHERE scope = 'pooling_booking' AND id = ${bookingId}
            )
            UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.ride)}::jsonb
            WHERE scope = 'pooling_ride' AND id = ${rideId}
          `;
                }
                else {
                    yield db.$executeRaw `
            UPDATE "MarketplaceRecord" SET data = ${JSON.stringify(result.booking)}::jsonb
            WHERE scope = 'pooling_booking' AND id = ${bookingId}
          `;
                }
            }
            return result;
        }), { maxWait: 3000, timeout: 6000 });
    });
}
