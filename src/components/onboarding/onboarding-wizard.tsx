"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeftIcon, ArrowRightIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StepIndicator } from "@/components/shared/step-indicator";
import { saveOnboardingAction } from "@/app/onboarding/actions";
import type { OnboardingInput } from "@/lib/validation/onboarding";
import {
  clearStoredDraft,
  draftFromInput,
  EMPTY_DRAFT,
  loadStoredDraft,
  ONBOARDING_STEPS,
  storeDraft,
  validateStep,
  type OnboardingDraft,
} from "./draft";
import { BudgetStep, ConcernsStep, PreferencesStep, ReviewStep, SensitivitiesStep, SkinTypeStep } from "./steps";

const STEP_COPY = [
  {
    title: "What's your monthly skincare budget?",
    description: "The most you'd like to spend on new products in a month. What you already own isn't counted against it.",
  },
  {
    title: "How would you describe your skin?",
    description: "Pick the closest match. It helps us favour products made for skin like yours.",
  },
  {
    title: "What would you most like help with?",
    description: "We'll prioritise products aimed at these concerns.",
  },
  {
    title: "Ingredients to leave out",
    description: "Both lists are optional. Anything you choose here is treated as a firm exclusion.",
  },
  {
    title: "Anything you'd prefer?",
    description: "Nice-to-haves that help break ties between similar products.",
  },
  {
    title: "Check your answers",
    description: "Make any changes, then save. You can edit all of this later.",
  },
];

const LAST_STEP = ONBOARDING_STEPS.length - 1;

/** Fields that belong to each step, so a server-side error can send the user back to it. */
const STEP_FOR_ERROR: [RegExp, number][] = [
  [/^budget/, 0],
  [/^skinType/, 1],
  [/^concerns/, 2],
  [/^(sensitivities|excludedIngredients)/, 3],
  [/^(preferredIngredients|productPreferences)/, 4],
];

function toInput(draft: OnboardingDraft): OnboardingInput {
  return {
    ...draft,
    budget: { ...draft.budget, monthlyBudgetRupees: draft.budget.monthlyBudgetRupees ?? 0 },
    skinType: draft.skinType ?? "UNSURE",
  };
}

export function OnboardingWizard({
  initial,
  isGuest,
}: {
  /** Existing answers when editing a saved profile. */
  initial: OnboardingInput | null;
  isGuest: boolean;
}) {
  const router = useRouter();
  const isEditing = initial !== null;
  const [{ draft, step }, setState] = useState<{ draft: OnboardingDraft; step: number }>(() => {
    if (initial) return { draft: draftFromInput(initial), step: 0 };
    return loadStoredDraft() ?? { draft: EMPTY_DRAFT, step: 0 };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, startSaving] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasNavigated = useRef(false);

  // Keep a draft of new profiles in this tab, so a refresh doesn't lose answers.
  useEffect(() => {
    if (!isEditing) storeDraft(draft, step);
  }, [draft, step, isEditing]);

  // Move focus to the new step's heading so keyboard and screen-reader users land in context.
  useEffect(() => {
    if (!hasNavigated.current) return;
    headingRef.current?.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const update = (patch: Partial<OnboardingDraft>) => {
    setState((s) => ({ ...s, draft: { ...s.draft, ...patch } }));
    if (Object.keys(errors).length > 0) setErrors({});
  };

  const goTo = (next: number) => {
    hasNavigated.current = true;
    setErrors({});
    setState((s) => ({ ...s, step: Math.min(Math.max(next, 0), LAST_STEP) }));
  };

  const next = () => {
    const stepErrors = validateStep(step, draft);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    goTo(step + 1);
  };

  const save = () => {
    startSaving(async () => {
      const result = await saveOnboardingAction(toInput(draft));
      if (result.ok) {
        clearStoredDraft();
        toast.success(isEditing ? "Profile updated. Your plan has been refreshed." : "Profile saved. Here's your plan.");
        router.push("/plan");
        return;
      }
      toast.error(result.message);
      if (result.errors) {
        setErrors(result.errors);
        const firstKey = Object.keys(result.errors)[0] ?? "";
        const target = STEP_FOR_ERROR.find(([pattern]) => pattern.test(firstKey))?.[1];
        if (target !== undefined) {
          hasNavigated.current = true;
          setState((s) => ({ ...s, step: target }));
        }
      }
    });
  };

  const stepProps = { draft, update, errors };
  const copy = STEP_COPY[step]!;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <StepIndicator steps={ONBOARDING_STEPS} current={step} />

      <form
        className="mt-10"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === LAST_STEP) save();
          else next();
        }}
      >
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-[2rem] leading-tight text-ink outline-none sm:text-[2.5rem]">
          {copy.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">{copy.description}</p>

        <div className="mt-9">
          {step === 0 && <BudgetStep {...stepProps} />}
          {step === 1 && <SkinTypeStep {...stepProps} />}
          {step === 2 && <ConcernsStep {...stepProps} />}
          {step === 3 && <SensitivitiesStep {...stepProps} />}
          {step === 4 && <PreferencesStep {...stepProps} />}
          {step === 5 && <ReviewStep {...stepProps} goTo={goTo} isGuest={isGuest} />}
        </div>

        <div className="sticky bottom-0 z-10 -mx-5 mt-10 flex items-center justify-between gap-3 border-t border-line bg-canvas px-5 py-4 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          {step > 0 ? (
            <Button type="button" variant="ghost" onClick={() => goTo(step - 1)} disabled={isSaving}>
              <ArrowLeftIcon /> Back
            </Button>
          ) : (
            <span />
          )}
          {step < LAST_STEP ? (
            <Button type="submit" size="lg">
              Continue <ArrowRightIcon />
            </Button>
          ) : (
            <Button type="submit" size="lg" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2Icon className="animate-spin" /> Saving…
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Save my profile"
              )}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
