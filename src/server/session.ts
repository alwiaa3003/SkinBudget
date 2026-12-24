import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_RATE_RULES, clientIp, consumeRateLimit, isRateLimitEnabled, RateLimitedError } from "@/server/rate-limit";

/** The minimum the UI needs to know about the person using the app. */
export interface Viewer {
  id: string;
  name: string;
  /** Null for guests: their placeholder email is an internal detail and never shown. */
  email: string | null;
  isGuest: boolean;
}

/**
 * Reads the session once per request (deduplicated with React's cache).
 * `io()` marks this as request-time work: the session check reads the clock, which
 * must never be captured into a prerendered shell. It resolves immediately at request time.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const requestHeaders = await headers();
  await io();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const isGuest = Boolean((session.user as { isAnonymous?: boolean | null }).isAnonymous);
  return {
    id: session.user.id,
    name: isGuest ? "Guest" : session.user.name,
    email: isGuest ? null : session.user.email,
    isGuest,
  };
});

/**
 * Returns the current user's id, creating a guest session if there isn't one yet.
 * Only call this from Server Actions (they can set cookies). Guests are created lazily —
 * on the first save — so visitors who just browse never leave rows behind.
 */
export async function getOrCreateViewerId(): Promise<string> {
  const viewer = await getViewer();
  if (viewer) return viewer.id;
  const requestHeaders = await headers();
  // Guest creation runs server-side (not through Better Auth's HTTP router), so it's
  // limited here, per IP address.
  if (isRateLimitEnabled()) {
    const decision = await consumeRateLimit(db, `guest:${clientIp(requestHeaders)}`, APP_RATE_RULES.guest);
    if (!decision.allowed) throw new RateLimitedError(decision.retryAfter ?? APP_RATE_RULES.guest.window);
  }
  const result = await auth.api.signInAnonymous({ headers: requestHeaders });
  if (!result?.user?.id) throw new Error("Could not start a guest session");
  return result.user.id;
}
