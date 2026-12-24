/**
 * Morning and evening grouping. This is ordering only, not usage instructions: the notes
 * always defer to each product's own directions.
 *
 * - Cleanser and moisturiser: morning and evening.
 * - Sunscreen: morning, last step.
 * - Treatment: evening, unless it's a vitamin C product without a retinoid, which goes in
 *   the morning (brands commonly position vitamin C for daytime).
 */
import type { CategoryValue } from "@/lib/vocabulary";
import type { RoutineSchedule, RoutineStep } from "@/lib/engine/types";

export interface ScheduleInput {
  step: RoutineStep;
  families: string[];
}

const ORDER: CategoryValue[] = ["CLEANSER", "TREATMENT", "MOISTURISER", "SUNSCREEN"];

export function buildSchedule(items: readonly ScheduleInput[], strongActiveCount: number): RoutineSchedule {
  const AM: RoutineStep[] = [];
  const PM: RoutineStep[] = [];
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.step.category) - ORDER.indexOf(b.step.category));

  for (const { step, families } of sorted) {
    switch (step.category) {
      case "CLEANSER":
      case "MOISTURISER":
        AM.push(step);
        PM.push(step);
        break;
      case "SUNSCREEN":
        AM.push(step);
        break;
      case "TREATMENT":
        if (families.includes("vitamin-c") && !families.includes("retinoid")) AM.push(step);
        else PM.push(step);
        break;
    }
  }

  const notes = ["Follow the directions on each product's pack. They take priority over this order."];
  if (AM.some((s) => s.category === "SUNSCREEN")) notes.push("Sunscreen goes on last in the morning.");
  if (items.some((i) => i.step.source !== "owned")) notes.push("Start new products one at a time, a few days apart.");
  if (strongActiveCount >= 2) {
    notes.push("Your routine has more than one leave-on product with strong actives. Check each pack for guidance on using them together.");
  }
  return { AM, PM, notes };
}
