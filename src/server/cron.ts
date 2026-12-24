import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "@/lib/db";
import { runMaintenance } from "@/server/maintenance";

const noStore = { "Cache-Control": "no-store" };

/** Constant-time comparison (hashing first makes the lengths equal). */
function secretMatches(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * The daily clean-up behind GET /api/cron/cleanup. Removes guests inactive past the
 * retention period and expired rate-limit counters.
 *
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Without CRON_SECRET set, the
 * endpoint is switched off, so it can never be triggered anonymously.
 */
export async function handleCleanupRequest(request: Request, db: Db, secret: string | undefined = process.env.CRON_SECRET): Promise<Response> {
  if (!secret) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });

  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  if (!given || !secretMatches(given, secret)) {
    return Response.json({ error: "Unauthorised" }, { status: 401, headers: noStore });
  }

  try {
    const summary = await runMaintenance(db);
    return Response.json(summary, { headers: noStore });
  } catch (error) {
    console.error("Scheduled clean-up failed:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "Clean-up failed" }, { status: 500, headers: noStore });
  }
}
