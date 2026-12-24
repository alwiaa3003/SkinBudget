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

/**
 * Rate-limit counters (ours and Better Auth's) hold an IP address or account id. Every
 * window is an hour or less, so anything untouched for a day is safe to remove.
 */
export const RATE_LIMIT_RETENTION_HOURS = 24;

export async function deleteExpiredRateLimits(db: Db, now: Date = new Date()) {
  const cutoff = BigInt(now.getTime() - RATE_LIMIT_RETENTION_HOURS * 60 * 60 * 1000);
  const result = await db.rateLimit.deleteMany({ where: { lastRequest: { lt: cutoff } } });
  return result.count;
}

export interface MaintenanceSummary {
  guestsDeleted: number;
  rateLimitsDeleted: number;
}

/** Everything the daily clean-up does. Run by the cron route and `npm run db:cleanup-guests`. */
export async function runMaintenance(db: Db, now: Date = new Date()): Promise<MaintenanceSummary> {
  const guestsDeleted = await deleteInactiveGuests(db, now);
  const rateLimitsDeleted = await deleteExpiredRateLimits(db, now);
  return { guestsDeleted, rateLimitsDeleted };
}
