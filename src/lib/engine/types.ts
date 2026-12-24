/**
 * Types shared by the recommendation engine. The engine is pure TypeScript: it takes
 * plain data in and returns plain, JSON-serialisable data out. It never touches the
 * database, the network or the clock (the caller passes `now`).
 */
import type { PriceFreshness } from "@/lib/pricing";
import type {
  CategoryValue,
  ConcernValue,
  ProductPreference,
  ProductSkinType,
  SkinTypeValue,
} from "@/lib/vocabulary";

// ─────────────────────────────────────────────────────────────
// Inputs
// ─────────────────────────────────────────────────────────────

export interface EngineIngredient {
  name: string;
  families: string[];
  concentration: string | null;
  isKey: boolean;
}

export interface EnginePrice {
  pricePaise: number;
  mrpPaise: number | null;
  /** ISO timestamp, or null when the price was never verified. */
  verifiedAt: string | null;
}

export interface EngineProduct {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  suitableSkinTypes: ProductSkinType[];
  targetConcerns: ConcernValue[];
  claims: string[];
  texture: string | null;
  finish: string | null;
  spf: number | null;
  ingredientListStatus: "FULL" | "KEY_ONLY" | "UNAVAILABLE";
  /** Recorded ingredients: the brand's key ingredients, or every ingredient when FULL. */
  ingredients: EngineIngredient[];
  fullIngredientList: string | null;
  price: EnginePrice | null;
  verificationStatus: "VERIFIED" | "UNVERIFIED" | "USER_SUBMITTED";
}

export interface EngineProfile {
  skinType: SkinTypeValue;
  concerns: ConcernValue[];
  /** Families the user reacts to. Hard exclusion. */
  sensitivities: string[];
  /** Families the user would rather avoid. Hard exclusion. */
  excludedIngredients: string[];
  /** Families the user would like. Soft scoring signal only. */
  preferredIngredients: string[];
  productPreferences: string[];
}

export interface EngineBudget {
  monthlyBudgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  /** Whole percent; always 0 for STRICT. */
  flexPercent: number;
}

export interface EngineInventoryItem {
  /** The inventory row id (UserProduct.id). */
  id: string;
  product: EngineProduct;
  percentRemaining: number | null;
  /** ISO timestamp. */
  purchaseDate: string | null;
  estimatedUsageDays: number | null;
}

/** User choices that steer one plan, carried forward when the plan is regenerated. */
export interface PlanRequest {
  /** Category → product id the user chose to swap in. */
  pins: Partial<Record<CategoryValue, string>>;
  /** Categories the user doesn't want to buy right now. Owned products are still used. */
  skipped: CategoryValue[];
}

export const EMPTY_REQUEST: PlanRequest = { pins: {}, skipped: [] };

export interface EngineInput {
  profile: EngineProfile;
  budget: EngineBudget;
  inventory: EngineInventoryItem[];
  /** Products that may be recommended for purchase (the public catalogue). */
  catalogue: EngineProduct[];
  request: PlanRequest;
  now: Date;
}

// ─────────────────────────────────────────────────────────────
// Filtering
// ─────────────────────────────────────────────────────────────

export type ExclusionReason =
  | { kind: "contains-avoided"; family: string; ingredient: string; source: "sensitivity" | "exclusion" }
  | { kind: "skin-mismatch"; stated: ProductSkinType[] }
  | { kind: "no-verified-price" }
  | { kind: "outdated-price"; verifiedAt: string }
  | { kind: "low-spf"; spf: number | null }
  | { kind: "no-concern-match" }
  | { kind: "preference"; missed: ProductPreference[] }
  | { kind: "not-public" };

export interface ExcludedProduct {
  productId: string;
  category: CategoryValue;
  reasons: ExclusionReason[];
}

/** A preference's verdict for one product. "unknown" means the catalogue doesn't record it. */
export type PreferenceVerdict = "met" | "unknown" | "missed";

export interface PreferenceCheck {
  preference: ProductPreference;
  verdict: PreferenceVerdict;
}

/** How sure we are that a product is free of the families the user avoids. */
export interface IngredientCertainty {
  /** Avoided families confirmed absent (complete list, or a brand claim such as fragrance-free). */
  confirmedAbsent: string[];
  /** Avoided families we can't rule out because the ingredient list is incomplete. */
  unconfirmed: string[];
}

// ─────────────────────────────────────────────────────────────
// Scoring
// ─────────────────────────────────────────────────────────────

export type ScoreComponentKey = "skin" | "concern" | "ingredient" | "affordability" | "preference";

/** Structured facts behind a score, turned into sentences by the explanation module. */
export type ScoreNote =
  | { kind: "skin-match"; skinType: SkinTypeValue }
  | { kind: "skin-related"; skinType: SkinTypeValue; stated: ProductSkinType[] }
  | { kind: "skin-all-types" }
  | { kind: "skin-unstated" }
  | { kind: "skin-other"; stated: ProductSkinType[] }
  | { kind: "concern-match"; matched: ConcernValue[]; of: number }
  | { kind: "concern-none"; of: number }
  | { kind: "concern-not-asked" }
  | { kind: "ingredient-preferred"; families: string[] }
  | { kind: "ingredient-no-preferred-match" }
  | { kind: "ingredient-no-preference" }
  | { kind: "ingredient-certainty"; confirmedAbsent: string[]; unconfirmed: string[] }
  | { kind: "price-share"; pricePaise: number; budgetPaise: number }
  | { kind: "unit-price"; unitPaise: number; medianUnitPaise: number; unit: "ML" | "G" }
  | { kind: "price-outdated"; verifiedAt: string }
  | { kind: "preference-met"; preferences: ProductPreference[] }
  | { kind: "preference-unknown"; preferences: ProductPreference[] }
  | { kind: "preference-missed"; preferences: ProductPreference[] }
  | { kind: "preference-none" };

export interface ScoreComponent {
  /** 0–1. */
  value: number;
  weight: number;
  /** value × weight. */
  contribution: number;
  notes: ScoreNote[];
}

export interface ScoreBreakdown {
  /** 0–1. A measure of fit with the user's answers, not a clinical rating. */
  total: number;
  components: Record<ScoreComponentKey, ScoreComponent>;
}

// ─────────────────────────────────────────────────────────────
// Inventory
// ─────────────────────────────────────────────────────────────

export type InventoryState = "usable" | "running-low" | "used-up";

export interface InventoryAssessment {
  state: InventoryState;
  /** Estimated days left, when we can estimate it. */
  daysLeft: number | null;
  /** How long one pack is expected to last, in days. */
  packDays: number;
  /** What the estimate is based on. */
  basis: "percent" | "purchase-date" | "none";
  packDaysSource: "user" | "estimate";
}

// ─────────────────────────────────────────────────────────────
// Output
// ─────────────────────────────────────────────────────────────

export interface ProductSnapshot {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  keyIngredients: { name: string; concentration: string | null }[];
  claims: string[];
  texture: string | null;
  finish: string | null;
  spf: number | null;
  ingredientListStatus: "FULL" | "KEY_ONLY" | "UNAVAILABLE";
  verificationStatus: "VERIFIED" | "UNVERIFIED" | "USER_SUBMITTED";
}

export interface PriceSnapshot {
  pricePaise: number;
  mrpPaise: number | null;
  verifiedAt: string | null;
  freshness: PriceFreshness;
}

export interface CostSnapshot {
  /** Paid once, at the checkout. */
  upfrontPaise: number;
  /** Price spread over how long a pack lasts. */
  monthlyPaise: number;
  /** Paise per ml or g. */
  unitPaise: number;
  packDays: number;
  packDaysSource: "user" | "estimate";
}

export interface Explanation {
  /** One short sentence: why this product, in plain words. */
  summary: string;
  /** Supporting reasons, taken from the scoring and selection steps. */
  reasons: string[];
  /** Things the user should know, e.g. incomplete ingredient information. */
  cautions: string[];
}

export interface ScoredProduct {
  product: ProductSnapshot;
  price: PriceSnapshot | null;
  cost: CostSnapshot | null;
  score: ScoreBreakdown;
  preferences: PreferenceCheck[];
  certainty: IngredientCertainty;
  strongActives: string[];
}

export type PurchaseTier = "essential" | "replacement" | "optional";
export type PriorityLabel = "buy-first" | "can-wait" | "optional";

export interface PurchaseItem {
  category: CategoryValue;
  tier: PurchaseTier;
  label: PriorityLabel;
  /** 1 = buy first. */
  priority: number;
  /** Fits within this month's plan (base budget, or the flexible allowance when used). */
  fitsBudget: boolean;
  /** For items that don't fit: how much more would be needed right now. */
  shortfallPaise: number | null;
  /** True when this item is only affordable because of the flexible allowance. */
  usesFlex: boolean;
  candidate: ScoredProduct;
  explanation: Explanation;
  /** For replacements: the owned item it replaces and its estimated days left. */
  replaces: { inventoryId: string; daysLeft: number | null } | null;
  pinned: boolean;
}

export interface OwnedRoutineItem {
  inventoryId: string;
  category: CategoryValue;
  product: ProductSnapshot;
  assessment: InventoryAssessment;
  score: ScoreBreakdown;
  cost: CostSnapshot | null;
  explanation: Explanation;
}

export type RoutineSlot = "AM" | "PM";

export interface RoutineStep {
  category: CategoryValue;
  /** Where the product comes from. */
  source: "owned" | "buy" | "optional" | "deferred";
  productId: string;
  name: string;
  brandName: string;
  inventoryId: string | null;
}

export interface RoutineSchedule {
  AM: RoutineStep[];
  PM: RoutineStep[];
  notes: string[];
}

export type CategoryOutcome =
  | { kind: "owned" }
  | { kind: "owned-replace-soon" }
  | { kind: "purchase" }
  | { kind: "deferred" }
  | { kind: "skipped" }
  | { kind: "not-needed"; reason: "no-concerns" }
  | { kind: "no-candidates"; topReasons: { reason: ExclusionReason["kind"]; count: number }[] };

export interface CategoryReport {
  category: CategoryValue;
  core: boolean;
  outcome: CategoryOutcome;
  /** Owned items in this category that aren't used, and why. */
  unusedOwned: { inventoryId: string; productId: string; name: string; why: "spare" | "used-up" | "conflict"; detail: string | null }[];
  considered: number;
  excluded: number;
  /** Alternatives the user can swap in, best first (excludes the selected product). */
  alternatives: Alternative[];
  /** Plain-language notes, e.g. why a preference couldn't be met in this category. */
  notes: string[];
}

export interface Alternative {
  candidate: ScoredProduct;
  /** Difference in upfront cost against the current pick (positive = more expensive). */
  deltaPaise: number | null;
  /** Upfront total if this alternative were swapped in. */
  totalIfSwappedPaise: number;
  fit: "within-budget" | "within-flex" | "over-budget";
  explanation: Explanation;
}

export interface BudgetSummary {
  budgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  flexPercent: number;
  /** Highest amount the plan may reach (equals budget for strict budgets). */
  ceilingPaise: number;
  upfrontPaise: number;
  /** Upfront spend on optional items only. */
  optionalPaise: number;
  /** budget − upfront; negative when the flexible allowance is used. */
  remainingPaise: number;
  overspendPaise: number;
  /** Estimated monthly running cost of the whole routine, owned products included. */
  monthlyRoutinePaise: number;
  /** Monthly cost of products we couldn't price (e.g. your own products without a price). */
  unpricedItems: number;
  /** Cheapest way to cover every essential gap, ignoring the budget. Null if impossible. */
  essentialsMinimumPaise: number | null;
  limitation: string | null;
}

export type PlanWarning =
  | { kind: "outdated-prices"; count: number }
  | { kind: "incomplete-ingredients"; count: number; families: string[] }
  | { kind: "actives-limit"; limit: number; fromOwned: number }
  | { kind: "pin-ignored"; category: CategoryValue; productId: string }
  | { kind: "owned-conflict"; count: number }
  | { kind: "flex-used"; overspendPaise: number };

export interface PlanResult {
  engineVersion: string;
  generatedAt: string;
  request: PlanRequest;
  purchases: PurchaseItem[];
  owned: OwnedRoutineItem[];
  categories: CategoryReport[];
  schedule: RoutineSchedule;
  budget: BudgetSummary;
  warnings: PlanWarning[];
  /** Weights actually used, for transparency and reproducibility. */
  weights: Record<ScoreComponentKey, number>;
  /** Diagnostics about the optimisation run. */
  optimiser: { states: number; unitPaise: number; usedFlex: boolean; exact: boolean };
}
