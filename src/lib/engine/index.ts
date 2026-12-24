/**
 * SkinBudget recommendation engine — deterministic, explainable, no machine learning.
 * See docs/recommendation-engine.md for the method.
 */
export { generatePlan, normaliseRequest, toProductSnapshot } from "@/lib/engine/plan";
export { DEFAULT_ENGINE_CONFIG, ENGINE_VERSION, resolveConfig, type EngineConfig } from "@/lib/engine/config";
export { assessInventoryItem } from "@/lib/engine/inventory";
export { costSnapshot, estimatePackDays, monthlyCostPaise, unitPricePaise } from "@/lib/engine/costs";
export * from "@/lib/engine/types";
export { assessProductFit, categoryMedianUnitPaise, type ProductFit } from "@/lib/engine/fit";
