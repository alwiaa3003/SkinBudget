"use client";

import { useId, type ReactNode } from "react";
import { ShieldCheckIcon, SparklesIcon } from "lucide-react";
import { cn } from "cn";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ChipGroup, SelectionCard, SelectionCardGroup, SelectionChip } from "@/components/shared/selection";
import { BUDGET_SCALE, budgetToSliderIndex, flexibleCeiling, sliderIndexToBudget } from "@/lib/budget-scale";
import { formatINR } from "@/lib/format";
import {
  AVOIDABLE_FAMILIES,
  BUDGET_LIMITS,
  CONCERN_INFO,
  CONCERNS,
  FLEX_PERCENT_OPTIONS,
  INGREDIENT_FAMILIES,
  MAX_CONCERNS,
  PREFERABLE_FAMILIES,
  PRODUCT_PREFERENCE_KEYS,
  PRODUCT_PREFERENCES,
  SKIN_TYPE_INFO,
  SKIN_TYPES,
  type ConcernValue,
  type IngredientFamily,
  type SkinTypeValue,
} from "@/lib/vocabulary";
import type { OnboardingDraft } from "./draft";

export interface StepProps {
  draft: OnboardingDraft;
  update: (patch: Partial<OnboardingDraft>) => void;
  errors: Record<string, string>;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 text-sm text-danger" role="alert">
      {message}
    </p>
  );
}

function SubHeading({ id, children, hint }: { id?: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-3">
      <h3 id={id} className="text-base font-medium text-ink">
        {children}
      </h3>
      {hint && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ─── Step 1: budget ──────────────────────────────────────────

export function BudgetStep({ draft, update, errors }: StepProps) {
  const amountId = useId();
  const errorId = useId();
  const amount = draft.budget.monthlyBudgetRupees;
  const validAmount = amount !== null && amount >= BUDGET_LIMITS.min && amount <= BUDGET_LIMITS.max;
  const setAmount = (value: number | null) => update({ budget: { ...draft.budget, monthlyBudgetRupees: value } });

  return (
    <div className="space-y-10">
      <section>
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <p className="text-sm text-muted-foreground">Monthly budget for new products</p>
          <p className="mt-1 font-display text-5xl text-ink tabular-nums sm:text-6xl" aria-hidden="true">
            {validAmount ? formatINR(amount * 100) : "₹—"}
            <span className="ml-2 font-sans text-base text-muted-foreground">/ month</span>
          </p>
          <Slider
            className="mt-8"
            min={0}
            max={BUDGET_SCALE.length - 1}
            step={1}
            value={[budgetToSliderIndex(amount ?? BUDGET_LIMITS.default)]}
            onValueChange={([index]) => setAmount(sliderIndexToBudget(index!))}
            aria-label="Monthly budget"
            aria-valuetext={validAmount ? `${formatINR(amount * 100)} per month` : "No amount set"}
          />
          <div className="mt-3 flex justify-between text-xs text-muted-foreground">
            <span>{formatINR(BUDGET_LIMITS.min * 100)}</span>
            <span>{formatINR(BUDGET_LIMITS.max * 100)}</span>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <Label htmlFor={amountId} className="text-sm text-ink">
              Or type an amount
            </Label>
            <div className="relative mt-2">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground">₹</span>
              <Input
                id={amountId}
                inputMode="numeric"
                pattern="[0-9]*"
                className="pl-8 tabular-nums"
                value={amount ?? ""}
                aria-invalid={Boolean(errors["budget.monthlyBudgetRupees"])}
                aria-describedby={errors["budget.monthlyBudgetRupees"] ? errorId : undefined}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                  setAmount(digits === "" ? null : Number(digits));
                }}
              />
            </div>
          </div>
          <ChipGroup label="Common budgets">
            {BUDGET_LIMITS.presets.map((preset) => (
              <SelectionChip key={preset} selected={amount === preset} onToggle={() => setAmount(preset)}>
                {formatINR(preset * 100)}
              </SelectionChip>
            ))}
          </ChipGroup>
        </div>
        <FieldError id={errorId} message={errors["budget.monthlyBudgetRupees"]} />
      </section>

      <section aria-labelledby="budget-mode-heading">
        <SubHeading id="budget-mode-heading" hint="You can change this at any time.">
          How firm is this budget?
        </SubHeading>
        <SelectionCardGroup
          label="Budget type"
          value={draft.budget.mode}
          onValueChange={(mode) =>
            update({
              budget: {
                ...draft.budget,
                mode: mode as "STRICT" | "FLEXIBLE",
                flexPercent: mode === "STRICT" ? 0 : draft.budget.flexPercent || 10,
              },
            })
          }
          className="sm:grid-cols-2"
        >
          <SelectionCard
            value="STRICT"
            icon={<ShieldCheckIcon />}
            title="Strict"
            description="Never go over. If the essentials don't fit, we'll say so instead."
          />
          <SelectionCard
            value="FLEXIBLE"
            icon={<SparklesIcon />}
            title="Flexible"
            description="Allow a small overspend when it gets you a complete routine. Always shown clearly."
          />
        </SelectionCardGroup>

        {draft.budget.mode === "FLEXIBLE" && (
          <div className="mt-5 rounded-2xl bg-sage-wash p-5">
            <p className="text-sm font-medium text-ink" id="flex-label">
              How much extra is okay?
            </p>
            <ChipGroup label="Allowed overspend" className="mt-3">
              {FLEX_PERCENT_OPTIONS.map((pct) => (
                <SelectionChip
                  key={pct}
                  selected={draft.budget.flexPercent === pct}
                  onToggle={() => update({ budget: { ...draft.budget, flexPercent: pct } })}
                >
                  Up to {pct}%
                </SelectionChip>
              ))}
            </ChipGroup>
            {validAmount && draft.budget.flexPercent > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                Never more than{" "}
                <span className="font-medium text-ink">
                  {formatINR(flexibleCeiling(amount, draft.budget.flexPercent) * 100)}
                </span>{" "}
                in a month.
              </p>
            )}
            <FieldError id="flex-error" message={errors["budget.flexPercent"]} />
          </div>
        )}
      </section>
    </div>
  );
}

// ─── Step 2: skin type ───────────────────────────────────────

export function SkinTypeStep({ draft, update, errors }: StepProps) {
  return (
    <div>
      <SelectionCardGroup
        label="Skin type"
        value={draft.skinType ?? undefined}
        onValueChange={(value) => update({ skinType: value as SkinTypeValue })}
        className="sm:grid-cols-2"
      >
        {SKIN_TYPES.map((type) => (
          <SelectionCard key={type} value={type} title={SKIN_TYPE_INFO[type].label} description={SKIN_TYPE_INFO[type].description} />
        ))}
      </SelectionCardGroup>
      <FieldError id="skin-error" message={errors.skinType} />
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
        Go with what feels closest day to day. This only guides product suggestions. It isn&apos;t a diagnosis.
      </p>
    </div>
  );
}

// ─── Step 3: concerns ────────────────────────────────────────

export function ConcernsStep({ draft, update, errors }: StepProps) {
  const atLimit = draft.concerns.length >= MAX_CONCERNS;
  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <p className="text-sm text-muted-foreground">Pick up to {MAX_CONCERNS}. Leave it blank if you just want the basics.</p>
        <p className="shrink-0 text-sm font-medium text-ink tabular-nums" aria-live="polite">
          {draft.concerns.length} of {MAX_CONCERNS}
        </p>
      </div>
      <ChipGroup label="Skin concerns">
        {CONCERNS.map((concern) => {
          const selected = draft.concerns.includes(concern);
          return (
            <SelectionChip
              key={concern}
              selected={selected}
              disabled={!selected && atLimit}
              onToggle={() => update({ concerns: toggle<ConcernValue>(draft.concerns, concern) })}
            >
              {CONCERN_INFO[concern].label}
            </SelectionChip>
          );
        })}
      </ChipGroup>
      {atLimit && <p className="mt-3 text-sm text-muted-foreground">Remove one to choose a different concern.</p>}
      <FieldError id="concerns-error" message={errors.concerns} />
    </div>
  );
}

// ─── Step 4: sensitivities and exclusions ────────────────────

function FamilyChips({
  label,
  families,
  selected,
  blocked,
  blockedHint,
  onToggle,
}: {
  label: string;
  families: IngredientFamily[];
  selected: string[];
  blocked: string[];
  blockedHint: string;
  onToggle: (family: IngredientFamily) => void;
}) {
  return (
    <ChipGroup label={label}>
      {families.map((family) => {
        const isBlocked = blocked.includes(family);
        const info = INGREDIENT_FAMILIES[family];
        return (
          <SelectionChip
            key={family}
            selected={selected.includes(family)}
            disabled={isBlocked}
            hint={isBlocked ? blockedHint : info.hint}
            onToggle={() => onToggle(family)}
          >
            {info.label}
          </SelectionChip>
        );
      })}
    </ChipGroup>
  );
}

export function SensitivitiesStep({ draft, update }: StepProps) {
  return (
    <div className="space-y-9">
      <section>
        <SubHeading hint="Products known to contain these will be left out.">Anything your skin has reacted to?</SubHeading>
        <FamilyChips
          label="Ingredients you've reacted to"
          families={AVOIDABLE_FAMILIES}
          selected={draft.sensitivities}
          blocked={draft.excludedIngredients}
          blockedHint="Already in your 'rather avoid' list"
          onToggle={(f) => update({ sensitivities: toggle(draft.sensitivities, f) })}
        />
      </section>
      <section>
        <SubHeading hint="Personal preference is reason enough. These are left out too.">Anything you&apos;d rather avoid?</SubHeading>
        <FamilyChips
          label="Ingredients you'd rather avoid"
          families={AVOIDABLE_FAMILIES}
          selected={draft.excludedIngredients}
          blocked={draft.sensitivities}
          blockedHint="Already in your 'reacted to' list"
          onToggle={(f) => update({ excludedIngredients: toggle(draft.excludedIngredients, f) })}
        />
      </section>
      <div className="rounded-2xl bg-terracotta-soft/70 p-4 text-sm leading-relaxed text-ink">
        Many brands only publish their key ingredients. When a full ingredient list isn&apos;t available, SkinBudget
        will tell you it can&apos;t confirm a product is free of these, rather than guess. If you&apos;ve had a
        serious reaction, a dermatologist is the right person to ask.
      </div>
    </div>
  );
}

// ─── Step 5: preferences ─────────────────────────────────────

export function PreferencesStep({ draft, update, errors }: StepProps) {
  const avoided = [...draft.sensitivities, ...draft.excludedIngredients];
  return (
    <div className="space-y-9">
      <section>
        <SubHeading hint="Optional. Products with these get a small boost, never a pass on everything else.">
          Ingredients you&apos;d like
        </SubHeading>
        <FamilyChips
          label="Ingredients you'd like"
          families={PREFERABLE_FAMILIES}
          selected={draft.preferredIngredients}
          blocked={avoided}
          blockedHint="In your avoid list"
          onToggle={(f) => update({ preferredIngredients: toggle(draft.preferredIngredients, f) })}
        />
        <FieldError id="preferred-error" message={errors.preferredIngredients} />
      </section>

      <section>
        <SubHeading hint="Optional. Based on what brands state about their products.">Product preferences</SubHeading>
        <div className="grid gap-3 sm:grid-cols-2">
          {PRODUCT_PREFERENCE_KEYS.map((key) => {
            const id = `pref-${key}`;
            const checked = draft.productPreferences.includes(key);
            return (
              <label
                key={key}
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-2xl border bg-surface p-4 transition-colors",
                  checked ? "border-sage-strong bg-sage-wash" : "border-line hover:border-line-strong",
                )}
              >
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={() => update({ productPreferences: toggle(draft.productPreferences, key) })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-ink">{PRODUCT_PREFERENCES[key].label}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{PRODUCT_PREFERENCES[key].description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ─── Step 6: review ──────────────────────────────────────────

function familyLabels(values: string[]) {
  return values.map((v) => INGREDIENT_FAMILIES[v as IngredientFamily]?.label ?? v).join(", ");
}

export function ReviewStep({ draft, goTo, isGuest }: StepProps & { goTo: (step: number) => void; isGuest: boolean }) {
  const amount = draft.budget.monthlyBudgetRupees ?? 0;
  const rows: { label: string; value: ReactNode; step: number }[] = [
    {
      label: "Monthly budget",
      value: (
        <>
          {formatINR(amount * 100)} ·{" "}
          {draft.budget.mode === "STRICT"
            ? "strict"
            : `flexible, up to ${draft.budget.flexPercent}% over (${formatINR(flexibleCeiling(amount, draft.budget.flexPercent) * 100)})`}
        </>
      ),
      step: 0,
    },
    { label: "Skin type", value: draft.skinType ? SKIN_TYPE_INFO[draft.skinType].label : "Not chosen", step: 1 },
    {
      label: "Concerns",
      value: draft.concerns.length ? draft.concerns.map((c) => CONCERN_INFO[c].label).join(", ") : "None, just the basics",
      step: 2,
    },
    { label: "Reacted to", value: draft.sensitivities.length ? familyLabels(draft.sensitivities) : "Nothing", step: 3 },
    { label: "Rather avoid", value: draft.excludedIngredients.length ? familyLabels(draft.excludedIngredients) : "Nothing", step: 3 },
    { label: "Would like", value: draft.preferredIngredients.length ? familyLabels(draft.preferredIngredients) : "No preference", step: 4 },
    {
      label: "Preferences",
      value: draft.productPreferences.length
        ? draft.productPreferences.map((p) => PRODUCT_PREFERENCES[p as keyof typeof PRODUCT_PREFERENCES]?.label ?? p).join(", ")
        : "None",
      step: 4,
    },
  ];

  return (
    <div>
      <dl className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start gap-4 px-5 py-4">
            <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-6">
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="mt-0.5 text-sm text-ink sm:mt-0">{row.value}</dd>
            </div>
            <button
              type="button"
              onClick={() => goTo(row.step)}
              className="shrink-0 rounded-full px-2 text-sm font-medium text-sage-strong underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              Edit<span className="sr-only"> {row.label.toLowerCase()}</span>
            </button>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        {isGuest
          ? "You're not signed in, so this is saved as a guest profile in this browser. Create an account any time to keep it. Guest data is deleted after 30 days of inactivity."
          : "This will be saved to your account. You can edit or delete it at any time."}
      </p>
    </div>
  );
}
