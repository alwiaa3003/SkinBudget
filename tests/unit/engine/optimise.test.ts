import { describe, expect, it } from "vitest";
import { bruteForceOptimise, compareValues, optimise, type OptimiseGroup } from "@/lib/engine/optimise";

const opt = (key: string, rupees: number, value: number[], actives = 0) => ({ key, costPaise: rupees * 100, actives, value });

/** Deterministic PRNG so the property test is reproducible. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("optimise (multiple-choice knapsack)", () => {
  it("picks at most one option per group and never exceeds capacity", () => {
    const groups: OptimiseGroup[] = [
      { key: "a", options: [opt("a1", 300, [1, 5]), opt("a2", 100, [1, 3])] },
      { key: "b", options: [opt("b1", 300, [1, 5]), opt("b2", 200, [1, 2])] },
    ];
    const result = optimise({ groups, capacityPaise: 40_000, maxActives: 5 });
    expect(result.costPaise).toBeLessThanOrEqual(40_000);
    expect(result.choice.filter((c) => c !== null)).toHaveLength(2);
    // Covering both groups (value[0] = 2) beats one great pick.
    expect(result.value[0]).toBe(2);
    // ₹100 + ₹300 (score 8) beats ₹100 + ₹200 (score 5) and fits exactly.
    expect(result.value[1]).toBe(8);
  });

  it("is not a greedy sort: the best single item can lose to a better combination", () => {
    const groups: OptimiseGroup[] = [
      { key: "a", options: [opt("a-best", 600, [1, 10]), opt("a-ok", 300, [1, 7])] },
      { key: "b", options: [opt("b-only", 400, [1, 6])] },
    ];
    const result = optimise({ groups, capacityPaise: 70_000, maxActives: 5 });
    // Greedy by score would take a-best (₹600) and then couldn't afford b.
    expect(result.choice).toEqual([1, 0]);
    expect(result.costPaise).toBe(70_000);
  });

  it("respects the strong-active limit", () => {
    const groups: OptimiseGroup[] = [
      { key: "a", options: [opt("a-active", 100, [1, 9], 1), opt("a-plain", 100, [1, 5])] },
      { key: "b", options: [opt("b-active", 100, [1, 9], 1), opt("b-plain", 100, [1, 4])] },
    ];
    const result = optimise({ groups, capacityPaise: 100_000, maxActives: 1 });
    const picked = result.choice.map((c, g) => groups[g]!.options[c!]!.key);
    expect(picked.filter((k) => k.endsWith("active"))).toHaveLength(1);
    expect(result.value[1]).toBe(14);
  });

  it("returns an empty selection when nothing fits", () => {
    const result = optimise({ groups: [{ key: "a", options: [opt("a1", 500, [1, 1])] }], capacityPaise: 20_000, maxActives: 2 });
    expect(result.choice).toEqual([null]);
    expect(result.costPaise).toBe(0);
  });

  it("prefers the cheaper of two equally valuable plans", () => {
    const groups: OptimiseGroup[] = [{ key: "a", options: [opt("dear", 500, [1, 5]), opt("cheap", 300, [1, 5])] }];
    const result = optimise({ groups, capacityPaise: 100_000, maxActives: 2 });
    expect(result.costPaise).toBe(30_000);
  });

  it("is exact for prices with paise", () => {
    const groups: OptimiseGroup[] = [
      { key: "a", options: [{ key: "a1", costPaise: 24_950, actives: 0, value: [1, 1] }] },
      { key: "b", options: [{ key: "b1", costPaise: 25_050, actives: 0, value: [1, 1] }] },
    ];
    const result = optimise({ groups, capacityPaise: 50_000, maxActives: 2 });
    expect(result.exact).toBe(true);
    expect(result.value[0]).toBe(2);
  });

  it("falls back to whole-rupee rounding for huge tables without ever exceeding capacity", () => {
    const groups: OptimiseGroup[] = [{ key: "a", options: [{ key: "a1", costPaise: 101, actives: 0, value: [1] }] }];
    const result = optimise({ groups, capacityPaise: 1_000_000, maxActives: 0, maxCapacityUnits: 1_000 });
    expect(result.exact).toBe(false);
    expect(result.costPaise).toBeLessThanOrEqual(1_000_000);
    expect(result.choice).toEqual([0]);
  });

  it("matches brute force on 300 random instances", () => {
    const random = mulberry32(20261224);
    for (let run = 0; run < 300; run++) {
      const groups: OptimiseGroup[] = Array.from({ length: 1 + Math.floor(random() * 4) }, (_, g) => ({
        key: `g${g}`,
        options: Array.from({ length: Math.floor(random() * 5) }, (_, k) =>
          opt(`g${g}o${k}`, 50 + Math.floor(random() * 30) * 25, [Math.floor(random() * 2), Math.floor(random() * 2), Math.floor(random() * 1000)], random() < 0.3 ? 1 : 0),
        ),
      }));
      const capacityPaise = Math.floor(random() * 3_000) * 100;
      const maxActives = Math.floor(random() * 3);
      const dp = optimise({ groups, capacityPaise, maxActives });
      const brute = bruteForceOptimise({ groups, capacityPaise, maxActives });
      expect(compareValues(dp.value, brute.value), `run ${run}`).toBe(0);
      expect(dp.costPaise, `run ${run}`).toBe(brute.costPaise);
      expect(dp.costPaise).toBeLessThanOrEqual(capacityPaise);
    }
  });
});
