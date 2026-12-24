import type { Db } from "@/lib/db";

/** Guests with no session activity for this long are removed. */
export const GUEST_RETENTION_DAYS = 30;

/**
 * Deletes guest (anonymous) users whose sessions have all been inactive for longer than
 * the retention period, plus guests with no sessions at all that are older than it.
 * Cascading foreign keys remove their profile, budget, inventory and routines.
 */
export async function deleteInactiveGuests(db: Db, now: Date = new Date(), retentionDays = GUEST_RETENTION_DAYS) {
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const result = await db.user.deleteMany({
    where: {
      isAnonymous: true,
      createdAt: { lt: cutoff },
      sessions: { none: { updatedAt: { gte: cutoff } } },
    },
  });
  return result.count;
}
