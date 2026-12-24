/**
 * Explanations: turns the structured notes produced by scoring, filtering and selection
 * into short sentences. Nothing here invents a reason — every sentence maps to a fact the
 * engine actually used. Wording avoids medical claims: products "target" concerns
 * "according to the brand"; they never "treat" anything.
 */
import { formatINR } from "@/lib/format";
import type {
  CategoryValue,
  ConcernValue,
  IngredientFamily,
  ProductPreference,
  ProductSkinType,
  SkinTypeValue,
} from "@/lib/vocabulary";
import {
  CATEGORY_INFO,
  CONCERN_INFO,
  INGREDIENT_FAMILIES,
  PRODUCT_PREFERENCES,
  SKIN_TYPE_INFO,
} from "@/lib/vocabulary";
import type { ExclusionReason, Explanation, ScoreNote, ScoredProduct } from "@/lib/engine/types";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function listFormat(items: readonly string[], type: "conjunction" | "disjunction" = "conjunction"): string {
  return new Intl.ListFormat("en-IN", { type }).format(items);
}

export const familyLabel = (f: string) => INGREDIENT_FAMILIES[f as IngredientFamily]?.label ?? f;
export const concernLabel = (c: ConcernValue) => CONCERN_INFO[c].label.toLowerCase();
export const skinLabel = (s: SkinTypeValue | ProductSkinType) => SKIN_TYPE_INFO[s].label.toLowerCase();
export const preferenceLabel = (p: ProductPreference) => PRODUCT_PREFERENCES[p].label.toLowerCase();
export const categoryLabel = (c: CategoryValue) => CATEGORY_INFO[c].label.toLowerCase();

function unitText(paise: number, unit: "ML" | "G"): string {
  return `₹${(paise / 100).toFixed(2)} per ${unit === "ML" ? "ml" : "g"}`;
}

/** Families that can be confirmed absent only by a full list are described plainly. */
function familiesText(families: readonly string[]): string {
  return listFormat(families.map((f) => familyLabel(f).toLowerCase()));
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Sentences for the notes behind a score. */
export function describeNotes(notes: readonly ScoreNote[], category: CategoryValue): { reasons: string[]; cautions: string[] } {
  const reasons: string[] = [];
  const cautions: string[] = [];
  for (const note of notes) {
    switch (note.kind) {
      case "skin-match":
        reasons.push(`The brand says it suits ${skinLabel(note.skinType)} skin.`);
        break;
      case "skin-all-types":
        reasons.push("The brand says it suits all skin types.");
        break;
      case "skin-related":
        reasons.push(
          `The brand describes it for ${listFormat(note.stated.map(skinLabel), "disjunction")} skin, which overlaps with ${skinLabel(note.skinType)} skin.`,
        );
        break;
      case "skin-other":
        cautions.push(`The brand describes it for ${listFormat(note.stated.map(skinLabel), "disjunction")} skin.`);
        break;
      case "concern-match":
        reasons.push(
          `Targets ${listFormat(note.matched.map(concernLabel))} according to the brand${note.of > 1 ? ` (${note.matched.length} of your ${note.of} concerns)` : ""}.`,
        );
        break;
      case "ingredient-preferred":
        reasons.push(`Contains ${familiesText(note.families)}, which you said you'd like.`);
        break;
      case "ingredient-certainty":
        if (note.unconfirmed.length > 0) {
          cautions.push(
            `Only the brand's key ingredients are recorded, so we can't confirm it's free of ${familiesText(note.unconfirmed)}. Check the full ingredient list on the pack.`,
          );
        }
        if (note.confirmedAbsent.includes("fragrance")) {
          reasons.push("The brand states it's fragrance-free.");
        }
        break;
      case "unit-price": {
        const ratio = note.unitPaise / note.medianUnitPaise;
        const typical = `the typical ${unitText(note.medianUnitPaise, note.unit)} for ${CATEGORY_INFO[category].plural.toLowerCase()} here`;
        if (ratio <= 0.9) reasons.push(`Good value at ${unitText(note.unitPaise, note.unit)}, below ${typical}.`);
        else if (ratio >= 1.1) cautions.push(`${capitalise(unitText(note.unitPaise, note.unit))}, above ${typical}.`);
        break;
      }
      case "price-outdated":
        cautions.push(`The price was last checked on ${dateFormat.format(new Date(note.verifiedAt))}, so it may have changed.`);
        break;
      case "preference-met":
        reasons.push(`Meets your preference${note.preferences.length > 1 ? "s" : ""}: ${listFormat(note.preferences.map(preferenceLabel))}.`);
        break;
      case "preference-unknown":
        cautions.push(`We don't have the details to check: ${listFormat(note.preferences.map(preferenceLabel))}.`);
        break;
      case "preference-missed":
        cautions.push(`Doesn't meet your preference${note.preferences.length > 1 ? "s" : ""}: ${listFormat(note.preferences.map(preferenceLabel))}.`);
        break;
      default:
        break;
    }
  }
  return { reasons, cautions };
}

/** A short headline built from the strongest real reasons. */
export function summarise(scored: ScoredProduct, fallback: string): string {
  const parts: string[] = [];
  for (const note of scored.score.components.skin.notes) {
    if (note.kind === "skin-match") parts.push(`suits ${skinLabel(note.skinType)} skin`);
    if (note.kind === "skin-all-types") parts.push("suits all skin types");
  }
  for (const note of scored.score.components.concern.notes) {
    if (note.kind === "concern-match") parts.push(`targets ${listFormat(note.matched.map(concernLabel))}`);
  }
  if (parts.length < 2) {
    for (const note of scored.score.components.ingredient.notes) {
      if (note.kind === "ingredient-preferred") parts.push(`has ${familiesText(note.families)}`);
    }
  }
  if (parts.length === 0) return fallback;
  return `${capitalise(listFormat(parts.slice(0, 2)))}.`;
}

export function explainScored(scored: ScoredProduct, fallback: string, extra: { reasons?: string[]; cautions?: string[] } = {}): Explanation {
  const notes = Object.values(scored.score.components).flatMap((c) => c.notes);
  const described = describeNotes(notes, scored.product.category);
  return {
    summary: summarise(scored, fallback),
    reasons: [...(extra.reasons ?? []), ...described.reasons],
    cautions: [...described.cautions, ...(extra.cautions ?? [])],
  };
}

export function describeExclusion(reason: ExclusionReason): string {
  switch (reason.kind) {
    case "contains-avoided":
      return `Contains ${reason.ingredient} (${familyLabel(reason.family).toLowerCase()}), which you ${reason.source === "sensitivity" ? "react to" : "want to avoid"}.`;
    case "skin-mismatch":
      return `The brand describes it for ${listFormat(reason.stated.map(skinLabel), "disjunction")} skin.`;
    case "no-verified-price":
      return "We don't have a verified price for it.";
    case "outdated-price":
      return `Its price was last checked on ${dateFormat.format(new Date(reason.verifiedAt))}.`;
    case "low-spf":
      return reason.spf === null ? "Its SPF isn't stated." : `SPF ${reason.spf} is below SPF 30.`;
    case "no-concern-match":
      return "It doesn't target any of your concerns.";
    case "preference":
      return `Other options meet more of your preferences (this one isn't ${listFormat(reason.missed.map(preferenceLabel), "disjunction")}).`;
    case "not-public":
      return "It's a product you added yourself.";
  }
}

export const money = formatINR;
