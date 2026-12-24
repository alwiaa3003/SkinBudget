import { describe, expect, it } from "vitest";
import { compareHref, MAX_COMPARE, parseCompareIds } from "@/lib/compare";
import { formatINREstimate } from "@/lib/format";
import { clientIp, isRateLimitEnabled } from "@/server/rate-limit";

describe("parseCompareIds", () => {
  it("reads, trims and de-duplicates ids", () => {
    expect(parseCompareIds(" a1 ,b2,a1,, c3 ")).toEqual(["a1", "b2", "c3"]);
    expect(parseCompareIds(["a1,b2", "c3"])).toEqual(["a1", "b2", "c3"]);
    expect(parseCompareIds(undefined)).toEqual([]);
  });

  it("drops malformed ids and keeps at most the limit", () => {
    expect(parseCompareIds("ok-1,<script>,a b,../x,ok_2")).toEqual(["ok-1"]);
    expect(parseCompareIds("a,b,c,d,e,f")).toHaveLength(MAX_COMPARE);
    expect(parseCompareIds("x".repeat(65))).toEqual([]);
  });

  it("builds links back", () => {
    expect(compareHref(["a", "b"])).toBe("/compare?ids=a,b");
    expect(compareHref([])).toBe("/compare");
  });
});

describe("formatINREstimate", () => {
  it("rounds estimates to whole rupees", () => {
    expect(formatINREstimate(24_564)).toBe("₹246");
    expect(formatINREstimate(24_549)).toBe("₹245");
    expect(formatINREstimate(1_00_000_00)).toBe("₹1,00,000");
    expect(formatINREstimate(0)).toBe("₹0");
  });

  it("never shows a tiny cost as free", () => {
    expect(formatINREstimate(30)).toBe("under ₹1");
  });

  it("rejects non-finite values", () => {
    expect(() => formatINREstimate(Number.NaN)).toThrow(RangeError);
  });
});

describe("rate limit settings", () => {
  it("is on in production and off elsewhere unless set explicitly", () => {
    expect(isRateLimitEnabled({ NODE_ENV: "production" })).toBe(true);
    expect(isRateLimitEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(isRateLimitEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(isRateLimitEnabled({ NODE_ENV: "development", RATE_LIMIT_ENABLED: "true" })).toBe(true);
    expect(isRateLimitEnabled({ NODE_ENV: "production", RATE_LIMIT_ENABLED: "false" })).toBe(false);
  });

  it("takes the client IP from the proxy headers", () => {
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.9");
    expect(clientIp(new Headers({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
