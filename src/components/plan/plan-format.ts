import type { InventoryState, PriorityLabel, ScoreComponentKey } from "@/lib/engine/types";

/** Fit score on a 0–100 scale. A match with the user's answers, not a clinical rating. */
export const fitScore = (total: number) => Math.round(total * 100);

export const PRIORITY_INFO: Record<PriorityLabel, { label: string; description: string }> = {
  "buy-first": { label: "Buy first", description: "Steps you don't have yet. They fit this month's budget." },
  "can-wait": { label: "Can wait", description: "Replacements for things running low, and steps that don't fit this month." },
  optional: { label: "Optional", description: "Extras for your concerns. Nice to have, never required." },
};

export const COMPONENT_INFO: Record<ScoreComponentKey, { label: string; description: string }> = {
  skin: { label: "Skin type", description: "Whether the brand says it suits your skin type." },
  concern: { label: "Concerns", description: "How many of your concerns the brand says it targets." },
  ingredient: { label: "Ingredients", description: "Ingredients you'd like, and how sure we are about ones you avoid." },
  affordability: { label: "Affordability", description: "Its price against your budget, and its price per ml or g." },
  preference: { label: "Preferences", description: "Texture, finish and claims you asked for." },
};

export const INVENTORY_STATE_INFO: Record<InventoryState, { label: string; variant: "sage" | "terracotta" | "danger" }> = {
  usable: { label: "In use", variant: "sage" },
  "running-low": { label: "Running low", variant: "terracotta" },
  "used-up": { label: "Used up", variant: "danger" },
};

export function packLifeText(days: number): string {
  if (days >= 60) return `about ${Math.round(days / 30)} months`;
  if (days >= 28) return "about a month";
  if (days >= 14) return `about ${Math.round(days / 7)} weeks`;
  return `about ${days} day${days === 1 ? "" : "s"}`;
}
