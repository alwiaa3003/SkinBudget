import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { exportUserData } from "@/server/account";
import { APP_RATE_RULES, consumeRateLimit, isRateLimitEnabled, RATE_LIMIT_MESSAGE } from "@/server/rate-limit";

/** GET /api/account/export: downloads everything we store about the signed-in person (or guest). */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Sign in to download your data." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  try {
    if (isRateLimitEnabled()) {
      const decision = await consumeRateLimit(db, `export:${session.user.id}`, APP_RATE_RULES.export);
      if (!decision.allowed) {
        return Response.json(
          { error: RATE_LIMIT_MESSAGE },
          { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(decision.retryAfter ?? 60) } },
        );
      }
    }
    const data = await exportUserData(db, session.user.id);
    if (!data) {
      return Response.json({ error: "Account not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const date = data.exportedAt.slice(0, 10);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="skinbudget-data-${date}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    // Log the error type only: never the payload, which contains personal data.
    console.error("Data export failed:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "We couldn't prepare your download. Please try again." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
