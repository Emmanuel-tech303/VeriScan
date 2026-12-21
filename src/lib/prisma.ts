import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

/**
 * Returns a singleton PrismaClient backed by Supabase PostgreSQL when
 * DATABASE_URL is configured, or null if running with local SQLite fallback.
 */
export function getPrisma(): PrismaClient | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;

  if (!globalForPrisma.prisma) {
    const pool =
      globalForPrisma.pgPool ??
      new Pool({
        connectionString,
      });

    const adapter = new PrismaPg(pool);
    const client = new PrismaClient({ adapter });

    if (process.env.NODE_ENV !== "production") {
      globalForPrisma.pgPool = pool;
      globalForPrisma.prisma = client;
    }
    return client;
  }

  return globalForPrisma.prisma;
}
