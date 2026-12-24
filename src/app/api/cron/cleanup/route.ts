import { connection } from "next/server";
import { db } from "@/lib/db";
import { handleCleanupRequest } from "@/server/cron";

/** GET /api/cron/cleanup: the daily clean-up, scheduled in vercel.json. See server/cron.ts. */
export async function GET(request: Request) {
  // Always run per request: without this, the build would prerender the "switched off"
  // response (CRON_SECRET is unset at build time) and serve it forever.
  await connection();
  return handleCleanupRequest(request, db);
}
