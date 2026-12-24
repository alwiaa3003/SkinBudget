"use client";

import { useId } from "react";
import { ChipGroup, SelectionChip } from "@/components/shared/selection";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface UsageDraft {
  percentRemaining: number | null;
  purchaseDate: string;
  estimatedUsageDays: string;
}

export const EMPTY_USAGE: UsageDraft = { percentRemaining: null, purchaseDate: "", estimatedUsageDays: "" };

export const AMOUNT_OPTIONS: { value: number | null; label: string }[] = [
  { value: 100, label: "Full or new" },
  { value: 75, label: "About ¾" },
  { value: 50, label: "About half" },
  { value: 25, label: "About ¼" },
  { value: 10, label: "Nearly empty" },
  { value: 0, label: "Used up" },
  { value: null, label: "Not sure" },
];

/** Converts the form draft into the action's input shape. */
export function usageInput(draft: UsageDraft) {
  return {
    percentRemaining: draft.percentRemaining,
    purchaseDate: draft.purchaseDate || null,
    estimatedUsageDays: draft.estimatedUsageDays ? Number(draft.estimatedUsageDays) : null,
  };
}

export function UsageFields({
  draft,
  onChange,
  errors,
  estimateDays,
  today,
}: {
  draft: UsageDraft;
  onChange: (draft: UsageDraft) => void;
  errors: Record<string, string>;
  /** Our pack-life estimate, shown as a hint. */
  estimateDays: number | null;
  today: string;
}) {
  const dateId = useId();
  const daysId = useId();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-ink">How much is left?</p>
        <ChipGroup label="How much is left" className="mt-2">
          {AMOUNT_OPTIONS.map((option) => (
            <SelectionChip
              key={option.label}
              selected={draft.percentRemaining === option.value}
              onToggle={() => onChange({ ...draft, percentRemaining: option.value })}
            >
              {option.label}
            </SelectionChip>
          ))}
        </ChipGroup>
        {errors.percentRemaining && <p className="mt-2 text-sm text-danger">{errors.percentRemaining}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={dateId} className="text-sm text-ink">
            Bought or opened on <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id={dateId}
            type="date"
            max={today}
            className="mt-2"
            value={draft.purchaseDate}
            aria-invalid={Boolean(errors.purchaseDate)}
            onChange={(e) => onChange({ ...draft, purchaseDate: e.target.value })}
          />
          {errors.purchaseDate && <p className="mt-2 text-sm text-danger">{errors.purchaseDate}</p>}
        </div>
        <div>
          <Label htmlFor={daysId} className="text-sm text-ink">
            A pack lasts me <span className="font-normal text-muted-foreground">(days, optional)</span>
          </Label>
          <Input
            id={daysId}
            inputMode="numeric"
            pattern="[0-9]*"
            className="mt-2 tabular-nums"
            placeholder={estimateDays ? `We estimate ${estimateDays}` : "e.g. 60"}
            value={draft.estimatedUsageDays}
            aria-invalid={Boolean(errors.estimatedUsageDays)}
            onChange={(e) => onChange({ ...draft, estimatedUsageDays: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) })}
          />
          {errors.estimatedUsageDays && <p className="mt-2 text-sm text-danger">{errors.estimatedUsageDays}</p>}
        </div>
      </div>
    </div>
  );
}
