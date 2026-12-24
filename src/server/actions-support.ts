import "server-only";
import { db } from "@/lib/db";
import { generateAndSavePlan, type GenerateOptions } from "@/server/plan";
import { getEngineCatalogue } from "@/server/catalogue";
import {
  APP_RATE_RULES,
  consumeRateLimit,
  isRateLimitEnabled,
  RATE_LIMIT_MESSAGE,
  RateLimitedError,
  type RateRuleName,
} from "@/server/rate-limit";

/** The shape every Server Action returns to the client. Never includes private data. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; message: string; errors?: Record<string, string> };

export const GENERIC_ERROR = "Something went wrong on our side. Please try again.";

/** Returns an error result when the caller is over the limit, otherwise null. */
export async function checkRateLimit(rule: RateRuleName, subject: string): Promise<ActionResult | null> {
  if (!isRateLimitEnabled()) return null;
  const decision = await consumeRateLimit(db, `${rule}:${subject}`, APP_RATE_RULES[rule]);
  return decision.allowed ? null : { ok: false, message: RATE_LIMIT_MESSAGE };
}

/** Regenerates and saves the user's plan if they have a profile. */
export async function regeneratePlan(userId: string, options: Omit<GenerateOptions, "catalogue"> = {}) {
  const catalogue = await getEngineCatalogue();
  return generateAndSavePlan(db, userId, { ...options, catalogue });
}

/** Turns an unexpected error into a safe result. Logs only the error's type, never request data. */
export function failure(action: string, error: unknown): { ok: false; message: string } {
  if (error instanceof RateLimitedError) return { ok: false, message: RATE_LIMIT_MESSAGE };
  console.error(`${action} failed:`, error instanceof Error ? error.name : "unknown error");
  return { ok: false, message: GENERIC_ERROR };
}
