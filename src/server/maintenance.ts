import type { Db } from "@/lib/db";

export const GUEST_RETENTION_DAYS = 30;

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

export async function runMaintenance(db: Db, now: Date = new Date()): Promise<MaintenanceSummary> {
  const guestsDeleted = await deleteInactiveGuests(db, now);
  const rateLimitsDeleted = await deleteExpiredRateLimits(db, now);
  return { guestsDeleted, rateLimitsDeleted };
}
