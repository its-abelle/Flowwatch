import "dotenv/config";
import pg from "pg";
const globalDb = globalThis as unknown as { flowwatchPool?: pg.Pool };
export const pool =
  globalDb.flowwatchPool ??
  new pg.Pool({
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://flowwatch:flowwatch@127.0.0.1:5433/flowwatch",
    max: 6,
    connectionTimeoutMillis: 5000,
  });
if (process.env.NODE_ENV !== "production") globalDb.flowwatchPool = pool;
