import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";

/** The minimum the UI needs to know about the person using the app. */
export interface Viewer {
  id: string;
  name: string;
  /** Null for guests: their placeholder email is an internal detail and never shown. */
  email: string | null;
  isGuest: boolean;
}

/** Reads the session once per request (deduplicated with React's cache). */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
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
  const result = await auth.api.signInAnonymous({ headers: await headers() });
  if (!result?.user?.id) throw new Error("Could not start a guest session");
  return result.user.id;
}
