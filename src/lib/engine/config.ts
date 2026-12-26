import type { CategoryValue } from "@/lib/vocabulary";
import type { ScoreComponentKey } from "@/lib/engine/types";

export const ENGINE_VERSION = "1.0.0";

export interface EngineConfig {
  version: string;
  weights: Record<ScoreComponentKey, number>;
  coreCategories: CategoryValue[];
  categoryOrder: CategoryValue[];
  optionalValueFactor: number;
  maxLeaveOnActives: number;
  maxLeaveOnActivesSensitive: number;
  strongActiveFamilies: string[];
  minSpf: number;
  outdatedPricePolicy: "flag" | "exclude";
  outdatedAffordabilityFactor: number;
  inventory: {
    lowPercent: number;
    lowDays: number;
  };
  dailyUsage: Record<CategoryValue, number>;
  maxAlternatives: number;
  maxCapacityUnits: number;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  version: ENGINE_VERSION,
  weights: { skin: 0.3, concern: 0.25, ingredient: 0.2, affordability: 0.15, preference: 0.1 },
  coreCategories: ["CLEANSER", "MOISTURISER", "SUNSCREEN"],
  categoryOrder: ["CLEANSER", "MOISTURISER", "SUNSCREEN", "TREATMENT"],
  optionalValueFactor: 0.8,
  maxLeaveOnActives: 2,
  maxLeaveOnActivesSensitive: 1,
  strongActiveFamilies: ["aha", "bha", "retinoid", "benzoyl-peroxide", "vitamin-c", "azelaic-acid"],
  minSpf: 30,
  outdatedPricePolicy: "flag",
  outdatedAffordabilityFactor: 0.75,
  inventory: { lowPercent: 25, lowDays: 14 },
  dailyUsage: { CLEANSER: 1.5, MOISTURISER: 1, SUNSCREEN: 1.25, TREATMENT: 0.3 },
  maxAlternatives: 5,
  maxCapacityUnits: 250_000,
};

export class EngineConfigError extends Error {
  override name = "EngineConfigError";
}

export function resolveConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  const config: EngineConfig = {
    ...DEFAULT_ENGINE_CONFIG,
    ...overrides,
    weights: { ...DEFAULT_ENGINE_CONFIG.weights, ...overrides.weights },
    inventory: { ...DEFAULT_ENGINE_CONFIG.inventory, ...overrides.inventory },
    dailyUsage: { ...DEFAULT_ENGINE_CONFIG.dailyUsage, ...overrides.dailyUsage },
  };
  validateConfig(config);
  return config;
}

export function validateConfig(config: EngineConfig): void {
  const weights = Object.values(config.weights);
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) {
    throw new EngineConfigError("Weights must be non-negative numbers");
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) {
    throw new EngineConfigError(`Weights must sum to 1 (got ${sum.toFixed(4)})`);
  }
  if (config.optionalValueFactor < 0 || config.optionalValueFactor > 1) {
    throw new EngineConfigError("optionalValueFactor must be between 0 and 1");
  }
  if (config.maxLeaveOnActives < 0 || config.maxLeaveOnActivesSensitive < 0) {
    throw new EngineConfigError("Active limits must be non-negative");
  }
  if (Object.values(config.dailyUsage).some((u) => !(u > 0))) {
    throw new EngineConfigError("Daily usage estimates must be positive");
  }
  if (config.outdatedAffordabilityFactor < 0 || config.outdatedAffordabilityFactor > 1) {
    throw new EngineConfigError("outdatedAffordabilityFactor must be between 0 and 1");
  }
}
