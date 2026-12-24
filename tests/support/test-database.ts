import { randomBytes } from "node:crypto";
import { createPrismaClient } from "../../src/lib/db";

/**
 * Integration and end-to-end tests wipe user data, so they must never touch the
 * development or production database.
 */
export function getTestDatabaseUrl(env: Record<string, string | undefined> = process.env): string {
  const url = env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set. Add it to .env (see .env.example) to run integration and e2e tests.");
  }
  if (env.DATABASE_URL && normalise(url) === normalise(env.DATABASE_URL)) {
    throw new Error("TEST_DATABASE_URL is the same as DATABASE_URL. Use a separate test database.");
  }
  return url;
}

function normalise(url: string) {
  const u = new URL(url);
  return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
}

/**
 * Proves the two URLs reach different databases before anything is wiped. Comparing URLs
 * isn't enough: some servers (such as the local `prisma dev` server) serve one database
 * whatever name the URL uses. So this creates a uniquely named marker table through the
 * test URL and checks that it can't be seen through DATABASE_URL.
 */
export async function assertIsolatedFromAppDatabase(testUrl: string, appUrl: string | undefined) {
  if (!appUrl) return;
  const marker = `_test_isolation_${randomBytes(6).toString("hex")}`;
  const testDb = createPrismaClient(testUrl);
  const appDb = createPrismaClient(appUrl);
  try {
    await testDb.$executeRawUnsafe(`CREATE TABLE "${marker}" (id int)`);
    let visible = false;
    try {
      const rows = await appDb.$queryRaw<{ found: string | null }[]>`SELECT to_regclass(${`public."${marker}"`})::text AS found`;
      visible = rows[0]?.found != null;
    } catch {
      // The app database isn't reachable, so the tests can't harm it.
    }
    if (visible) {
      throw new Error(
        "TEST_DATABASE_URL and DATABASE_URL reach the same database. Point TEST_DATABASE_URL at a separate " +
          "database server (for local development: `npm run db:test:start`).",
      );
    }
  } finally {
    await testDb.$executeRawUnsafe(`DROP TABLE IF EXISTS "${marker}"`).catch(() => {});
    await Promise.all([testDb.$disconnect(), appDb.$disconnect()]);
  }
}
