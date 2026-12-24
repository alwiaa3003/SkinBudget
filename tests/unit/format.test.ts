import { describe, expect, it } from "vitest";
import { formatDate, formatINR, formatSize, formatUnitPrice, rupeesToPaise } from "@/lib/format";

describe("formatINR", () => {
  it("shows whole rupees without decimals", () => {
    expect(formatINR(129_900)).toBe("₹1,299");
    expect(formatINR(0)).toBe("₹0");
  });

  it("shows two decimals when there are paise", () => {
    expect(formatINR(129_950)).toBe("₹1,299.50");
    expect(formatINR(5)).toBe("₹0.05");
  });

  it("uses Indian digit grouping", () => {
    expect(formatINR(1_00_000_00)).toBe("₹1,00,000");
  });

  it("rejects non-finite values instead of printing NaN", () => {
    expect(() => formatINR(Number.NaN)).toThrow(RangeError);
    expect(() => formatINR(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("rupeesToPaise", () => {
  it("converts to integer paise", () => {
    expect(rupeesToPaise(499)).toBe(49_900);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
  });
});

describe("formatSize and formatUnitPrice", () => {
  it("formats sizes in ml and g", () => {
    expect(formatSize(80, "ML")).toBe("80 ml");
    expect(formatSize(50, "G")).toBe("50 g");
  });

  it("formats price per unit with paise precision", () => {
    expect(formatUnitPrice(34_900, 100, "ML")).toBe("₹3.49 / ml");
    expect(formatUnitPrice(49_900, 50, "G")).toBe("₹9.98 / g");
  });

  it("returns null for an invalid size rather than dividing by zero", () => {
    expect(formatUnitPrice(49_900, 0, "ML")).toBeNull();
  });
});

describe("formatDate", () => {
  it("formats dates in Indian time", () => {
    // 20:00 UTC on 23 Dec is already 24 Dec in India.
    expect(formatDate(new Date("2026-12-23T20:00:00Z"))).toBe("24 Dec 2026");
  });
});
