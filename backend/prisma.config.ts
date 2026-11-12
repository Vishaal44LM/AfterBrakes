import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

export default defineConfig({
  schema: './prisma/schema.prisma',

  // Required by prisma db push — tells the CLI what DB to connect to
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
  datasourceUrl: process.env.DIRECT_URL || process.env.DATABASE_URL,

  migrate: {
    async adapter(env) {
      const connectionString =
        env.DIRECT_URL ||
        env.DATABASE_URL ||
        'postgresql://postgres:postgres@localhost:5432/afterbrakes';

      const isLocal =
        connectionString.includes('localhost') ||
        connectionString.includes('127.0.0.1');

      const pool = new Pool({
        connectionString,
        ssl: isLocal ? false : { rejectUnauthorized: false },
      });

      return new PrismaPg(pool);
    },
  },
});
