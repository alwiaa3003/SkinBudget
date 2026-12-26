import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "@/lib/db";
import { runMaintenance } from "@/server/maintenance";

const noStore = { "Cache-Control": "no-store" };

function secretMatches(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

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
