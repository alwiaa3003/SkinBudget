import "dotenv/config";
import { createPrismaClient } from "@/lib/db";
import { deleteInactiveGuests, GUEST_RETENTION_DAYS } from "@/server/maintenance";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = createPrismaClient(url);
  try {
    const count = await deleteInactiveGuests(db);
    console.log(`Removed ${count} guest account(s) inactive for more than ${GUEST_RETENTION_DAYS} days.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
