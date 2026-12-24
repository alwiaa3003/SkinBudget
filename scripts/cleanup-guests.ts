import "dotenv/config";
import { createPrismaClient } from "@/lib/db";
import { GUEST_RETENTION_DAYS, RATE_LIMIT_RETENTION_HOURS, runMaintenance } from "@/server/maintenance";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = createPrismaClient(url);
  try {
    const { guestsDeleted, rateLimitsDeleted } = await runMaintenance(db);
    console.log(`Removed ${guestsDeleted} guest account(s) inactive for more than ${GUEST_RETENTION_DAYS} days.`);
    console.log(`Removed ${rateLimitsDeleted} rate-limit counter(s) older than ${RATE_LIMIT_RETENTION_HOURS} hours.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
