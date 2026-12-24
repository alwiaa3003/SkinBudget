/**
 * Price freshness rules. A price is only treated as current if it has a verification
 * timestamp that is recent enough. This is shared by the catalogue UI and (in Milestone 2)
 * the recommendation engine, so both describe prices the same way.
 */

/** Prices checked more than this many days ago are flagged as outdated. */
export const PRICE_MAX_AGE_DAYS = 90;

export type PriceFreshness = "verified" | "outdated" | "unverified";

export interface PriceObservation {
  pricePaise: number;
  mrpPaise: number | null;
  verifiedAt: Date | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function getPriceFreshness(
  verifiedAt: Date | null,
  now: Date = new Date(),
  maxAgeDays: number = PRICE_MAX_AGE_DAYS,
): PriceFreshness {
  if (!verifiedAt) return "unverified";
  const ageDays = (now.getTime() - verifiedAt.getTime()) / DAY_MS;
  return ageDays > maxAgeDays ? "outdated" : "verified";
}

/**
 * Picks the most recently verified observation; unverified observations are only used
 * when nothing verified exists.
 */
export function latestPrice<T extends PriceObservation>(prices: readonly T[]): T | null {
  let best: T | null = null;
  for (const price of prices) {
    if (!best) {
      best = price;
      continue;
    }
    if (price.verifiedAt && (!best.verifiedAt || price.verifiedAt > best.verifiedAt)) {
      best = price;
    }
  }
  return best;
}
