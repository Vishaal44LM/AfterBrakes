import 'dotenv/config';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/afterbrakes?schema=public';

const isLocal = !connectionString || connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
  max: 10,
  // Keep connections open for a while: opening a new one takes longer than the question it is for.
  idleTimeoutMillis: 60000,
  keepAlive: true,
});
// The database may close a resting connection. The pool simply opens another, so that must not stop the server.
pool.on('error', err => console.warn('[Database] Idle connection closed:', err.message));
const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });
export default prisma;
