"use client";

import { useTransition, type ReactNode } from "react";
import { Loader2Icon, RefreshCwIcon, RotateCcwIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  clearSwapAction,
  regeneratePlanAction,
  setStepSkippedAction,
  swapProductAction,
} from "@/app/(main)/plan/actions";
import type { CategoryValue } from "@/lib/vocabulary";

type Result = { ok: true; data?: { changed: boolean }; message?: string } | { ok: false; message: string };

function useActionButton() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>, success: string) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.data?.changed === false ? "Your plan is already up to date." : success);
      else toast.error(result.message);
    });
  return { pending, run };
}

interface BaseProps {
  children?: ReactNode;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "default" | "sm";
  className?: string;
}

export function RegeneratePlanButton({ children = "Refresh plan", variant = "outline", size = "default", className }: BaseProps) {
  const { pending, run } = useActionButton();
  return (
    <Button variant={variant} size={size} className={className} disabled={pending} onClick={() => run(regeneratePlanAction, "Plan refreshed.")}>
      {pending ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
      {children}
    </Button>
  );
}

export function SwapButton({
  category,
  productId,
  productName,
  label = "Use this instead",
  size = "sm",
  variant = "outline",
}: BaseProps & { category: CategoryValue; productId: string; productName: string; label?: string }) {
  const { pending, run } = useActionButton();
  return (
    <Button
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => run(() => swapProductAction({ category, productId }), `Swapped in ${productName}. Your plan has been recalculated.`)}
    >
      {pending && <Loader2Icon className="animate-spin" />}
      {label}
      <span className="sr-only">: {productName}</span>
    </Button>
  );
}

export function ClearSwapButton({ category, children = "Go back to our pick", size = "sm", variant = "ghost" }: BaseProps & { category: CategoryValue | null }) {
  const { pending, run } = useActionButton();
  return (
    <Button variant={variant} size={size} disabled={pending} onClick={() => run(() => clearSwapAction({ category }), "Back to our suggestions.")}>
      {pending ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
      {children}
    </Button>
  );
}

export function SkipStepButton({ category, skipped, label, size = "sm", variant = "ghost" }: BaseProps & { category: CategoryValue; skipped: boolean; label: string }) {
  const { pending, run } = useActionButton();
  return (
    <Button
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() =>
        run(
          () => setStepSkippedAction({ category, skipped }),
          skipped ? `We won't suggest buying a ${label} for now.` : `We'll suggest a ${label} again.`,
        )
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : skipped ? null : <RotateCcwIcon />}
      {skipped ? "Not now" : `Suggest a ${label} again`}
      {skipped && <span className="sr-only">: skip the {label}</span>}
    </Button>
  );
}
