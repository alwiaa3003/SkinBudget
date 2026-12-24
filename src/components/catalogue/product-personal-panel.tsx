import Link from "next/link";
import { CheckIcon, ColumnsIcon, InfoIcon } from "lucide-react";
import { OwnThisButton } from "@/components/inventory/inventory-dialogs";
import { SwapButton } from "@/components/plan/plan-controls";
import { fitScore } from "@/components/plan/plan-format";
import { ScoreMeters } from "@/components/plan/score-meters";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { describeExclusion, describeNotes } from "@/lib/engine/explain";
import { assessProductFit } from "@/lib/engine/fit";
import { getEngineCatalogue } from "@/server/catalogue";
import { ownedProductIds } from "@/server/inventory";
import { getLatestPlan } from "@/server/plan";
import { getProfileAndBudget } from "@/server/profile";
import { getViewer } from "@/server/session";

/**
 * The per-visitor part of a product page: "I own this", compare, swap into the
 * plan, and how the product scores against the visitor's own profile. Reads the
 * session, so the page renders it in its own Suspense boundary.
 */
export async function ProductPersonalPanel({ productId, productName }: { productId: string; productName: string }) {
  const viewer = await getViewer();
  const [owned, { profile, budget }, plan, catalogue] = viewer
    ? await Promise.all([ownedProductIds(db, viewer.id), getProfileAndBudget(db, viewer.id), getLatestPlan(db, viewer.id), getEngineCatalogue()])
    : [new Set<string>(), { profile: null, budget: null }, null, await getEngineCatalogue()];
  const product = catalogue.find((p) => p.id === productId);
  const isOwned = owned.has(productId);
  const shown = product ? plan?.result.purchases.find((x) => x.category === product.category) : undefined;
  const inPlan = shown?.candidate.product.id === productId;
  const fit = product && profile && budget ? assessProductFit(product, { catalogue, profile, budgetPaise: budget.monthlyBudgetPaise, now: new Date() }) : null;
  const notes = fit && product ? describeNotes(Object.values(fit.scored.breakdown.components).flatMap((c) => c.notes), product.category) : null;

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap gap-2">
        <OwnThisButton productId={productId} productName={productName} owned={isOwned} />
        <Button asChild variant="outline">
          <Link href={`/compare?ids=${productId}`}>
            <ColumnsIcon /> Compare
          </Link>
        </Button>
        {shown && !inPlan && !isOwned && fit && fit.excluded.length === 0 && (
          <SwapButton category={product!.category} productId={productId} productName={productName} label="Use in my plan" size="default" variant="secondary" />
        )}
      </div>

      {fit && notes ? (
        <section aria-labelledby="fit-heading" className="rounded-3xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="fit-heading" className="font-display text-xl text-ink">
              How it fits your profile
            </h2>
            {fit.excluded.length === 0 && (
              <span className="text-sm font-semibold text-sage-deep">Fit {fitScore(fit.scored.breakdown.total)}</span>
            )}
          </div>
          {inPlan && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-sage-deep">
              <CheckIcon className="size-4" aria-hidden="true" /> This is the suggestion on your plan.
            </p>
          )}
          {fit.excluded.length > 0 ? (
            <div className="mt-3 flex gap-2 rounded-2xl bg-terracotta-soft/70 p-4 text-sm leading-relaxed text-ink">
              <InfoIcon className="mt-0.5 size-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
              <div>
                <p className="font-medium">Your plan won&apos;t suggest buying this:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {fit.excluded.map((reason, i) => (
                    <li key={i}>{describeExclusion(reason)}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <>
              {notes.reasons.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm leading-relaxed text-ink">
                  {notes.reasons.map((r) => (
                    <li key={r} className="flex gap-2">
                      <CheckIcon className="mt-0.5 size-4 shrink-0 text-sage-strong" aria-hidden="true" /> {r}
                    </li>
                  ))}
                </ul>
              )}
              {notes.cautions.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm leading-relaxed text-muted-foreground">
                  {notes.cautions.map((c) => (
                    <li key={c} className="flex gap-2">
                      <InfoIcon className="mt-0.5 size-4 shrink-0 text-terracotta-strong" aria-hidden="true" /> {c}
                    </li>
                  ))}
                </ul>
              )}
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-medium text-sage-strong">How the score is worked out</summary>
                <div className="mt-3">
                  <ScoreMeters score={fit.scored.breakdown} />
                </div>
              </details>
            </>
          )}
        </section>
      ) : (
        !profile && (
          <p className="text-sm text-muted-foreground">
            <Link href="/onboarding" className="font-medium text-sage-strong underline-offset-4 hover:underline">
              Tell us about your skin
            </Link>{" "}
            to see how this product fits you and your budget.
          </p>
        )
      )}
    </div>
  );
}

export function ProductPersonalPanelSkeleton() {
  return (
    <div className="mt-6 flex gap-2" aria-hidden="true">
      <Skeleton className="h-10 w-32 rounded-full" />
      <Skeleton className="h-10 w-28 rounded-full" />
    </div>
  );
}
