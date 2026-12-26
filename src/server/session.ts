import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_RATE_RULES, clientIp, consumeRateLimit, isRateLimitEnabled, RateLimitedError } from "@/server/rate-limit";

export interface Viewer {
  id: string;
  name: string;
  email: string | null;
  isGuest: boolean;
}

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

export async function getOrCreateViewerId(): Promise<string> {
  const viewer = await getViewer();
  if (viewer) return viewer.id;
  const requestHeaders = await headers();
  if (isRateLimitEnabled()) {
    const decision = await consumeRateLimit(db, `guest:${clientIp(requestHeaders)}`, APP_RATE_RULES.guest);
    if (!decision.allowed) throw new RateLimitedError(decision.retryAfter ?? APP_RATE_RULES.guest.window);
  }
  const result = await auth.api.signInAnonymous({ headers: requestHeaders });
  if (!result?.user?.id) throw new Error("Could not start a guest session");
  return result.user.id;
}
