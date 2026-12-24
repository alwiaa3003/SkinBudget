import { execSync } from "node:child_process";
import { createPrismaClient } from "../../src/lib/db";
import { loadValidatedCatalogue, seedCatalogue } from "../../src/server/catalogue-seed";
import { assertIsolatedFromAppDatabase } from "./test-database";

/**
 * Brings the test database to a known state: checks it is isolated from the app database,
 * applies migrations, removes every user (cascading their profiles, budgets, inventory,
 * routines and submitted products) and seeds the curated catalogue.
 */
export async function prepareTestDatabase(url: string, appUrl = process.env.DATABASE_URL) {
  await assertIsolatedFromAppDatabase(url, appUrl);

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url },
  });

  const db = createPrismaClient(url);
  try {
    await db.user.deleteMany();
    await db.verification.deleteMany();
    await db.rateLimit.deleteMany();
    await seedCatalogue(db, loadValidatedCatalogue());
  } finally {
    await db.$disconnect();
  }
}
