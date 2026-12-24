import { describe, expect, it } from "vitest";
import { getPriceFreshness, latestPrice, PRICE_MAX_AGE_DAYS } from "@/lib/pricing";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-24T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);

describe("getPriceFreshness", () => {
  it("never treats a price without a verification date as current", () => {
    expect(getPriceFreshness(null, now)).toBe("unverified");
  });

  it("treats recently verified prices as verified, up to the limit", () => {
    expect(getPriceFreshness(daysAgo(0), now)).toBe("verified");
    expect(getPriceFreshness(daysAgo(PRICE_MAX_AGE_DAYS), now)).toBe("verified");
  });

  it("flags prices older than the limit as outdated", () => {
    expect(getPriceFreshness(daysAgo(PRICE_MAX_AGE_DAYS + 1), now)).toBe("outdated");
    expect(getPriceFreshness(daysAgo(400), now)).toBe("outdated");
  });

  it("accepts a custom limit", () => {
    expect(getPriceFreshness(daysAgo(10), now, 7)).toBe("outdated");
  });
});

describe("latestPrice", () => {
  const observation = (pricePaise: number, verifiedAt: Date | null) => ({ pricePaise, mrpPaise: null, verifiedAt });

  it("returns null when there are no prices", () => {
    expect(latestPrice([])).toBeNull();
  });

  it("picks the most recently verified observation, whatever the order", () => {
    const prices = [observation(49_900, daysAgo(30)), observation(54_900, daysAgo(2)), observation(44_900, daysAgo(60))];
    expect(latestPrice(prices)?.pricePaise).toBe(54_900);
  });

  it("prefers any verified price over an unverified one", () => {
    const prices = [observation(29_900, null), observation(49_900, daysAgo(200))];
    expect(latestPrice(prices)?.pricePaise).toBe(49_900);
  });

  it("falls back to an unverified price only when nothing is verified", () => {
    expect(latestPrice([observation(29_900, null)])?.pricePaise).toBe(29_900);
  });
});
