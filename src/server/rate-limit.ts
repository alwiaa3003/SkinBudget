/**
 * App-level rate limiting for Server Actions and route handlers, stored in the same
 * `rate_limit` table Better Auth uses (keys here always start with "app:", so the two
 * never collide). A fixed window per key, decided in one atomic SQL statement so
 * concurrent requests can't all slip through on a stale read.
 *
 * Better Auth limits its own HTTP endpoints (sign-in, sign-up, delete…); see lib/auth.ts.
 */
import { randomUUID } from "node:crypto";
import type { Db } from "@/lib/db";

export interface RateRule {
  /** Window length in seconds. Keep at or below one hour (Better Auth prunes older rows). */
  window: number;
  max: number;
}

export const APP_RATE_RULES = {
  guest: { window: 60 * 60, max: 30 },
  plan: { window: 10 * 60, max: 40 },
  profile: { window: 10 * 60, max: 30 },
  inventory: { window: 10 * 60, max: 80 },
  customProduct: { window: 60 * 60, max: 20 },
  export: { window: 60 * 60, max: 10 },
} satisfies Record<string, RateRule>;

export type RateRuleName = keyof typeof APP_RATE_RULES;

export interface RateDecision {
  allowed: boolean;
  /** Seconds until the window resets, when blocked. */
  retryAfter: number | null;
}

/** Whether limits are enforced: on in production unless explicitly turned off. */
export function isRateLimitEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.RATE_LIMIT_ENABLED === "true") return true;
  if (env.RATE_LIMIT_ENABLED === "false") return false;
  return env.NODE_ENV === "production";
}

export async function consumeRateLimit(db: Db, key: string, rule: RateRule, now = Date.now()): Promise<RateDecision> {
  const fullKey = `app:${key}`;
  const windowStart = now - rule.window * 1000;
  const rows = await db.$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "rate_limit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${fullKey}, 1, ${BigInt(now)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limit"."lastRequest" <= ${BigInt(windowStart)} THEN 1 ELSE "rate_limit"."count" + 1 END,
      "lastRequest" = CASE WHEN "rate_limit"."lastRequest" <= ${BigInt(windowStart)} THEN ${BigInt(now)} ELSE "rate_limit"."lastRequest" END
    RETURNING "count", "lastRequest"`;
  const row = rows[0]!;
  if (row.count <= rule.max) return { allowed: true, retryAfter: null };
  const resetAt = Number(row.lastRequest) + rule.window * 1000;
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((resetAt - now) / 1000)) };
}

/** The client IP from proxy headers (Vercel sets x-real-ip and x-forwarded-for). */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

export class RateLimitedError extends Error {
  override name = "RateLimitedError";
  constructor(readonly retryAfter: number) {
    super("Too many requests");
  }
}

export const RATE_LIMIT_MESSAGE = "You're doing that a lot. Please wait a few minutes and try again.";
