"use client";

import { useState, useTransition } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { updateBudgetAction } from "@/app/(main)/plan/actions";
import { EMPTY_DRAFT, validateStep, type OnboardingDraft } from "@/components/onboarding/draft";
import { BudgetStep } from "@/components/onboarding/steps";
import { Button } from "@/components/ui/button";

type BudgetDraft = OnboardingDraft["budget"];

/** Edits the monthly budget and rebuilds the plan. Reuses the onboarding budget step. */
export function BudgetEditor({ initial }: { initial: BudgetDraft }) {
  const [budget, setBudget] = useState<BudgetDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const draft: OnboardingDraft = { ...EMPTY_DRAFT, budget };
  const unchanged =
    budget.monthlyBudgetRupees === initial.monthlyBudgetRupees && budget.mode === initial.mode && budget.flexPercent === initial.flexPercent;

  const save = () => {
    const stepErrors = validateStep(0, draft);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    startTransition(async () => {
      const result = await updateBudgetAction({ ...budget, monthlyBudgetRupees: budget.monthlyBudgetRupees ?? undefined });
      if (result.ok) toast.success("Budget saved. Your plan has been recalculated.");
      else {
        setErrors(result.errors ?? {});
        toast.error(result.message);
      }
    });
  };

  return (
    <div>
      <BudgetStep draft={draft} update={(patch) => patch.budget && setBudget(patch.budget)} errors={errors} />
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={save} disabled={pending || unchanged}>
          {pending && <Loader2Icon className="animate-spin" />} Update my plan
        </Button>
        {!unchanged && (
          <Button variant="ghost" size="lg" onClick={() => setBudget(initial)} disabled={pending}>
            Reset
          </Button>
        )}
      </div>
    </div>
  );
}

/** "Use this budget" for a milestone row. */
export function UseBudgetButton({ rupees, mode, flexPercent }: { rupees: number; mode: "STRICT" | "FLEXIBLE"; flexPercent: number }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await updateBudgetAction({ monthlyBudgetRupees: rupees, mode, flexPercent });
          if (result.ok) toast.success("Budget saved. Your plan has been recalculated.");
          else toast.error(result.message);
        })
      }
    >
      {pending && <Loader2Icon className="animate-spin" />} Use this budget
    </Button>
  );
}
