"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
require("dotenv/config");
const pg_1 = require("pg");
const adapter_pg_1 = require("@prisma/adapter-pg");
const client_1 = require("@prisma/client");
const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/afterbrakes?schema=public';
const isLocal = !connectionString || connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
const pool = new pg_1.Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    max: 10,
});
const adapter = new adapter_pg_1.PrismaPg(pool);
exports.prisma = new client_1.PrismaClient({ adapter });
exports.default = exports.prisma;
