import type { PriceFreshness } from "@/lib/pricing";
import type {
  CategoryValue,
  ConcernValue,
  ProductPreference,
  ProductSkinType,
  SkinTypeValue,
} from "@/lib/vocabulary";

export interface EngineIngredient {
  name: string;
  families: string[];
  concentration: string | null;
  isKey: boolean;
}

export interface EnginePrice {
  pricePaise: number;
  mrpPaise: number | null;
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
  ingredients: EngineIngredient[];
  fullIngredientList: string | null;
  price: EnginePrice | null;
  verificationStatus: "VERIFIED" | "UNVERIFIED" | "USER_SUBMITTED";
}

export interface EngineProfile {
  skinType: SkinTypeValue;
  concerns: ConcernValue[];
  sensitivities: string[];
  excludedIngredients: string[];
  preferredIngredients: string[];
  productPreferences: string[];
}

export interface EngineBudget {
  monthlyBudgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  flexPercent: number;
}

export interface EngineInventoryItem {
  id: string;
  product: EngineProduct;
  percentRemaining: number | null;
  purchaseDate: string | null;
  estimatedUsageDays: number | null;
}

export interface PlanRequest {
  pins: Partial<Record<CategoryValue, string>>;
  skipped: CategoryValue[];
}

export const EMPTY_REQUEST: PlanRequest = { pins: {}, skipped: [] };

export interface EngineInput {
  profile: EngineProfile;
  budget: EngineBudget;
  inventory: EngineInventoryItem[];
  catalogue: EngineProduct[];
  request: PlanRequest;
  now: Date;
}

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

export type PreferenceVerdict = "met" | "unknown" | "missed";

export interface PreferenceCheck {
  preference: ProductPreference;
  verdict: PreferenceVerdict;
}

export interface IngredientCertainty {
  confirmedAbsent: string[];
  unconfirmed: string[];
}

export type ScoreComponentKey = "skin" | "concern" | "ingredient" | "affordability" | "preference";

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
  value: number;
  weight: number;
  contribution: number;
  notes: ScoreNote[];
}

export interface ScoreBreakdown {
  total: number;
  components: Record<ScoreComponentKey, ScoreComponent>;
}

export type InventoryState = "usable" | "running-low" | "used-up";

export interface InventoryAssessment {
  state: InventoryState;
  daysLeft: number | null;
  packDays: number;
  basis: "percent" | "purchase-date" | "none";
  packDaysSource: "user" | "estimate";
}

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
  upfrontPaise: number;
  monthlyPaise: number;
  unitPaise: number;
  packDays: number;
  packDaysSource: "user" | "estimate";
}

export interface Explanation {
  summary: string;
  reasons: string[];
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
  priority: number;
  fitsBudget: boolean;
  shortfallPaise: number | null;
  usesFlex: boolean;
  candidate: ScoredProduct;
  explanation: Explanation;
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
  unusedOwned: { inventoryId: string; productId: string; name: string; why: "spare" | "used-up" | "conflict"; detail: string | null }[];
  considered: number;
  excluded: number;
  alternatives: Alternative[];
  notes: string[];
}

export interface Alternative {
  candidate: ScoredProduct;
  deltaPaise: number | null;
  totalIfSwappedPaise: number;
  fit: "within-budget" | "within-flex" | "over-budget";
  explanation: Explanation;
}

export interface BudgetSummary {
  budgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  flexPercent: number;
  ceilingPaise: number;
  upfrontPaise: number;
  optionalPaise: number;
  remainingPaise: number;
  overspendPaise: number;
  monthlyRoutinePaise: number;
  unpricedItems: number;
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
  weights: Record<ScoreComponentKey, number>;
  optimiser: { states: number; unitPaise: number; usedFlex: boolean; exact: boolean };
}
