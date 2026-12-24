import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Creates a Prisma client using the node-postgres driver adapter (required by Prisma 7).
 * Exported so scripts and tests can create clients for other databases.
 */
export function createPrismaClient(connectionString: string) {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export type Db = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as { prisma?: Db };

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }
  return url;
}

/**
 * The shared application client. In development the instance is cached on globalThis so
 * hot reloads don't open a new connection pool on every change.
 */
export const db: Db = globalForPrisma.prisma ?? createPrismaClient(getConnectionString());

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
