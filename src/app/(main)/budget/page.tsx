import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon, WalletIcon } from "lucide-react";
import { BudgetEditor, UseBudgetButton } from "@/components/plan/budget-editor";
import { BudgetSplit } from "@/components/plan/budget-split";
import { PRIORITY_INFO, packLifeText } from "@/components/plan/plan-format";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BUDGET_SCALE } from "@/lib/budget-scale";
import { db } from "@/lib/db";
import { listFormat } from "@/lib/engine/explain";
import { findBudgetMilestones, type Milestone } from "@/lib/engine/milestones";
import { normaliseRequest } from "@/lib/engine/plan";
import type { PlanResult } from "@/lib/engine/types";
import { formatINR, formatINREstimate } from "@/lib/format";
import { CATEGORY_INFO, type CategoryValue } from "@/lib/vocabulary";
import { getEngineCatalogue } from "@/server/catalogue";
import { queryEngineInventory } from "@/server/engine-data";
import { getLatestPlan } from "@/server/plan";
import { getProfileAndBudget } from "@/server/profile";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Budget planner" };

interface CostRow {
  key: string;
  category: CategoryValue;
  name: string;
  status: string;
  upfrontPaise: number | null;
  monthlyPaise: number | null;
  packDays: number | null;
}

function costRows(plan: PlanResult): CostRow[] {
  const rows: CostRow[] = plan.owned.map((o) => ({
    key: `owned-${o.inventoryId}`,
    category: o.category,
    name: o.product.name,
    status: "You own this",
    upfrontPaise: null,
    monthlyPaise: o.cost?.monthlyPaise ?? null,
    packDays: o.cost?.packDays ?? o.assessment.packDays,
  }));
  for (const p of plan.purchases) {
    if (!p.fitsBudget || p.tier === "replacement") continue;
    rows.push({
      key: `buy-${p.category}`,
      category: p.category,
      name: p.candidate.product.name,
      status: p.tier === "optional" ? "Optional" : "Buy first",
      upfrontPaise: p.candidate.cost!.upfrontPaise,
      monthlyPaise: p.candidate.cost!.monthlyPaise,
      packDays: p.candidate.cost!.packDays,
    });
  }
  const order = ["CLEANSER", "TREATMENT", "MOISTURISER", "SUNSCREEN"];
  return rows.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

function MonthlyCostTable({ plan }: { plan: PlanResult }) {
  const rows = costRows(plan);
  const max = Math.max(1, ...rows.map((r) => r.monthlyPaise ?? 0));
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nothing in your routine yet.</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm sm:min-w-[34rem]">
        <caption className="sr-only">Upfront price and estimated monthly cost for each product in your routine</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-4 font-normal">Product</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Upfront</th>
            <th scope="col" className="hidden py-2 pr-4 font-normal sm:table-cell">A pack lasts</th>
            <th scope="col" className="hidden w-[30%] py-2 pr-4 font-normal sm:table-cell">
              <span className="sr-only">Monthly cost bar</span>
            </th>
            <th scope="col" className="py-2 text-right font-normal">Per month</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              <th scope="row" className="py-3 pr-4 text-left font-normal">
                <span className="block text-xs text-muted-foreground">
                  {CATEGORY_INFO[r.category].label} · {r.status}
                </span>
                <span className="block font-medium text-ink">{r.name}</span>
                {r.packDays && <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">A pack lasts {packLifeText(r.packDays)}</span>}
              </th>
              <td className="py-3 pr-4 text-right whitespace-nowrap text-ink tabular-nums">{r.upfrontPaise === null ? "—" : formatINR(r.upfrontPaise)}</td>
              <td className="hidden py-3 pr-4 whitespace-nowrap text-muted-foreground sm:table-cell">{r.packDays ? packLifeText(r.packDays) : "—"}</td>
              <td className="hidden py-3 pr-4 sm:table-cell" aria-hidden="true">
                {r.monthlyPaise !== null && (
                  <div className="h-2 rounded-r-[4px] bg-viz-essential" style={{ width: `${(r.monthlyPaise / max) * 100}%` }} />
                )}
              </td>
              <td className="py-3 text-right font-medium whitespace-nowrap text-ink tabular-nums">
                {r.monthlyPaise === null ? "Unknown" : `≈ ${formatINREstimate(r.monthlyPaise)}`}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="pt-3 text-left font-medium text-ink">Total</th>
            <td className="pt-3 pr-4 text-right font-medium text-ink tabular-nums">{formatINR(plan.budget.upfrontPaise)}</td>
            <td colSpan={2} className="hidden sm:table-cell" />
            <td className="pt-3 text-right font-medium text-ink tabular-nums">≈ {formatINREstimate(plan.budget.monthlyRoutinePaise)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

const MILESTONE_TITLE: Record<Milestone["key"], string> = {
  "all-essentials": "Every essential step",
  everything: "Everything in your plan",
};

/** Says what the milestone's plan actually buys, from its purchases. */
function milestoneDescription(m: Milestone): string {
  if (m.key === "all-essentials") return "Cleanser, moisturiser and sunscreen, using what you own first.";
  const parts = ["the essentials"];
  if (m.plan.purchases.some((p) => p.tier === "replacement")) parts.push("replacements for what's running low");
  const optional = m.plan.purchases.filter((p) => p.tier === "optional").map((p) => CATEGORY_INFO[p.category].label.toLowerCase());
  if (optional.length > 0) parts.push(`the optional ${listFormat(optional)}`);
  const text = listFormat(parts);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

async function BudgetContent() {
  const viewer = await getViewer();
  const { profile, budget } = viewer ? await getProfileAndBudget(db, viewer.id) : { profile: null, budget: null };
  if (!viewer || !profile || !budget) {
    return (
      <>
        <PageHeader eyebrow="Budget planner" title="Plan your skincare spending" />
        <EmptyState
          icon={<WalletIcon />}
          title="Set a budget first"
          description="Answer a few questions about your budget and skin, and we'll show what it covers and what more would get you."
          action={
            <Button asChild size="lg">
              <Link href="/onboarding">
                Get started <ArrowRightIcon />
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  const [saved, inventory, catalogue] = await Promise.all([
    getLatestPlan(db, viewer.id),
    queryEngineInventory(db, viewer.id),
    getEngineCatalogue(),
  ]);
  const plan = saved?.result ?? null;
  const milestones = findBudgetMilestones(
    { profile, budget, inventory, catalogue, request: normaliseRequest(plan?.request), now: new Date() },
    BUDGET_SCALE,
  );
  const initial = { monthlyBudgetRupees: Math.round(budget.monthlyBudgetPaise / 100), mode: budget.mode, flexPercent: budget.flexPercent };

  return (
    <>
      <PageHeader
        eyebrow="Budget planner"
        title="What your budget covers"
        description="Change your monthly budget and see your plan recalculate. Upfront prices are what you pay at checkout; monthly costs spread each price over how long a pack lasts."
        actions={
          <Button asChild variant="outline">
            <Link href="/plan">
              Back to my plan <ArrowRightIcon />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <section aria-labelledby="edit-budget-heading">
          <h2 id="edit-budget-heading" className="sr-only">
            Edit your budget
          </h2>
          <BudgetEditor key={budget.updatedAt.toISOString()} initial={initial} />
        </section>

        <div className="space-y-6">
          {plan && (
            <section className="rounded-3xl border border-line bg-surface p-6 sm:p-7" aria-labelledby="split-heading">
              <h2 id="split-heading" className="eyebrow">This month</h2>
              <p className="mt-3 text-[1.75rem] leading-tight font-semibold text-ink">
                {formatINR(plan.budget.upfrontPaise)}
                <span className="ml-2 text-base font-normal text-muted-foreground">of {formatINR(plan.budget.budgetPaise)} planned</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {Math.round((plan.budget.upfrontPaise / plan.budget.budgetPaise) * 100)}% of your budget
                {plan.budget.overspendPaise > 0 ? `, using ${formatINR(plan.budget.overspendPaise)} of your flexible allowance` : ""}.
              </p>
              <BudgetSplit budget={plan.budget} purchases={plan.purchases} className="mt-5" />
              {plan.budget.limitation && <p className="mt-5 rounded-2xl bg-terracotta-soft p-4 text-sm leading-relaxed text-ink">{plan.budget.limitation}</p>}
            </section>
          )}

          <section className="rounded-3xl border border-line bg-surface p-6 sm:p-7" aria-labelledby="milestones-heading">
            <h2 id="milestones-heading" className="eyebrow">What different budgets get you</h2>
            {milestones.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">We couldn&apos;t find a budget up to {formatINR(BUDGET_SCALE.at(-1)! * 100)} that covers every step with your current answers.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {milestones.map((m) => {
                  const isCurrent = m.budgetPaise === budget.monthlyBudgetPaise;
                  const enough = m.budgetPaise <= budget.monthlyBudgetPaise;
                  return (
                    <li key={m.key} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium text-ink">{MILESTONE_TITLE[m.key]}</p>
                        <p className="text-sm text-muted-foreground">{milestoneDescription(m)}</p>
                        <p className="mt-1 text-sm text-ink">
                          From <span className="font-medium">{formatINR(m.budgetPaise)}</span> a month
                          <span className="text-muted-foreground"> · spends {formatINR(m.plan.budget.upfrontPaise)} upfront</span>
                        </p>
                      </div>
                      {enough ? (
                        <p className="text-sm font-medium text-sage-deep">{isCurrent ? "Your budget" : "Covered by your budget"}</p>
                      ) : (
                        <UseBudgetButton rupees={m.budgetPaise / 100} mode={budget.mode} flexPercent={budget.flexPercent} />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-4 text-xs text-muted-foreground">Worked out by re-running your plan at each amount, using today&apos;s recorded prices.</p>
          </section>
        </div>
      </div>

      {plan && (
        <>
          <section className="mt-12 rounded-3xl border border-line bg-surface p-6 sm:p-7" aria-labelledby="monthly-heading">
            <h2 id="monthly-heading" className="font-display text-2xl text-ink">
              Upfront price vs monthly cost
            </h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">
              Monthly cost is the price divided over how long a pack lasts at typical use. You can set your own pack life in My products.
            </p>
            <MonthlyCostTable plan={plan} />
          </section>

          <section className="mt-6 grid gap-4 md:grid-cols-3" aria-label="Purchases by priority">
            {(["buy-first", "can-wait", "optional"] as const).map((label) => {
              const items = plan.purchases.filter((p) => p.label === label);
              return (
                <div key={label} className="rounded-3xl border border-line bg-surface p-5">
                  <h2 className="text-base font-medium text-ink">{PRIORITY_INFO[label].label}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{PRIORITY_INFO[label].description}</p>
                  {items.length === 0 ? (
                    <p className="mt-4 text-sm text-muted-foreground">Nothing here.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {items.map((p) => (
                        <li key={`${p.category}-${p.tier}`} className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              {CATEGORY_INFO[p.category].label} · {p.fitsBudget ? "fits this month" : "doesn't fit this month"}
                            </p>
                            <p className="text-sm leading-snug font-medium text-ink">{p.candidate.product.name}</p>
                          </div>
                          <p className="text-sm font-medium whitespace-nowrap text-ink tabular-nums">{formatINR(p.candidate.cost!.upfrontPaise)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </>
  );
}

function BudgetSkeleton() {
  return (
    <div aria-label="Loading budget planner" role="status">
      <div className="pt-14 pb-8">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="mt-4 h-11 w-80 max-w-full rounded-xl" />
      </div>
      <div className="grid gap-10 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    </div>
  );
}

export default function BudgetPage() {
  return (
    <div className="page-container pb-20">
      <Suspense fallback={<BudgetSkeleton />}>
        <BudgetContent />
      </Suspense>
    </div>
  );
}
