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
