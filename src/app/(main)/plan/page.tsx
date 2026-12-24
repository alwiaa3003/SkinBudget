import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ArrowRightIcon, ClipboardListIcon, InfoIcon, PackagePlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { BudgetSplit } from "@/components/plan/budget-split";
import { ClearSwapButton, RegeneratePlanButton, SkipStepButton } from "@/components/plan/plan-controls";
import { INVENTORY_STATE_INFO, PRIORITY_INFO } from "@/components/plan/plan-format";
import { PurchaseCard } from "@/components/plan/purchase-card";
import { RoutineScheduleView } from "@/components/plan/routine-schedule";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import type { CategoryReport, PlanResult, PlanWarning, PriorityLabel } from "@/lib/engine/types";
import { familyLabel, listFormat } from "@/lib/engine/explain";
import { formatDate, formatINR, formatINREstimate } from "@/lib/format";
import { CATEGORY_INFO, CONCERN_INFO, SKIN_TYPE_INFO } from "@/lib/vocabulary";
import { getCatalogueImages } from "@/server/catalogue";
import { getLatestPlan } from "@/server/plan";
import { getProfileAndBudget } from "@/server/profile";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Your plan" };

function StatTile({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-[1.75rem] leading-tight font-semibold text-ink">{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function SideCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function warningText(w: PlanWarning): string | null {
  switch (w.kind) {
    case "outdated-prices":
      return `${w.count} price${w.count === 1 ? " was" : "s were"} last checked more than 90 days ago and may have changed.`;
    case "incomplete-ingredients":
      return `For ${w.count} product${w.count === 1 ? "" : "s"}, only key ingredients are listed, so we can't confirm ${w.count === 1 ? "it's" : "they're"} free of ${listFormat(w.families.map((f) => familyLabel(f).toLowerCase()))}. Check the full list on the pack.`;
    case "actives-limit":
      return `Your own products already include ${w.fromOwned} leave-on products with strong actives, so we haven't added more.`;
    case "pin-ignored":
      return `The ${CATEGORY_INFO[w.category].label.toLowerCase()} you chose earlier no longer fits your answers, so we've suggested another.`;
    case "owned-conflict":
      return `${w.count} of your products contain${w.count === 1 ? "s" : ""} an ingredient you avoid, so we've left ${w.count === 1 ? "it" : "them"} out of your routine.`;
    case "flex-used":
      return null;
  }
}

function coverage(plan: PlanResult) {
  const core = plan.categories.filter((c) => c.core);
  const covered = core.filter((c) => ["owned", "owned-replace-soon", "purchase"].includes(c.outcome.kind)).length;
  return { covered, total: core.length };
}

function LeftOutSteps({ reports }: { reports: CategoryReport[] }) {
  const left = reports.filter((r) => ["skipped", "not-needed", "no-candidates"].includes(r.outcome.kind));
  if (left.length === 0) return null;
  return (
    <section aria-labelledby="left-out-heading" className="mt-12">
      <h2 id="left-out-heading" className="font-display text-2xl text-ink">
        Steps not in this plan
      </h2>
      <ul className="mt-4 divide-y divide-line rounded-3xl border border-line bg-surface">
        {left.map((r) => {
          const label = CATEGORY_INFO[r.category].label;
          return (
            <li key={r.category} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="text-sm font-medium text-ink">{label}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {r.outcome.kind === "skipped" && "You chose not to buy one for now."}
                  {r.outcome.kind === "not-needed" && "You haven't picked any concerns, so a treatment isn't needed. It's always optional."}
                  {r.outcome.kind === "no-candidates" && (r.notes[0] ?? "We couldn't find one that fits your answers.")}
                </p>
              </div>
              {r.outcome.kind === "skipped" && <SkipStepButton category={r.category} skipped={false} label={label.toLowerCase()} variant="outline" />}
              {r.outcome.kind === "not-needed" && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/onboarding">Add concerns</Link>
                </Button>
              )}
              {r.outcome.kind === "no-candidates" && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/onboarding">Review your answers</Link>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function PlanContent() {
  const viewer = await getViewer();
  const { profile, budget } = viewer ? await getProfileAndBudget(db, viewer.id) : { profile: null, budget: null };

  if (!viewer || !profile || !budget) {
    return (
      <>
        <PageHeader eyebrow="Your plan" title="Your plan starts with a few questions" />
        <EmptyState
          icon={<ClipboardListIcon />}
          title="No plan yet"
          description="Tell us your budget and a little about your skin. We'll build a complete routine, starting with anything you already own. It takes about two minutes and you don't need an account."
          action={
            <Button asChild size="lg">
              <Link href="/onboarding">
                Build my plan <ArrowRightIcon />
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  const [saved, images] = await Promise.all([getLatestPlan(db, viewer.id), getCatalogueImages()]);
  if (!saved) {
    return (
      <>
        <PageHeader eyebrow="Your plan" title="Ready when you are" />
        <EmptyState
          icon={<ClipboardListIcon />}
          title="Build your plan"
          description="Your profile is saved. We'll use it, your budget and any products you've added to put together a routine and a shopping list."
          action={<RegeneratePlanButton variant="default">Build my plan</RegeneratePlanButton>}
        />
      </>
    );
  }

  const plan = saved.result;
  const { covered, total } = coverage(plan);
  const groups = (["buy-first", "can-wait", "optional"] as PriorityLabel[])
    .map((label) => ({ label, items: plan.purchases.filter((p) => p.label === label) }))
    .filter((g) => g.items.length > 0);
  const reportFor = (category: string) => plan.categories.find((c) => c.category === category);
  const hasPins = Object.keys(plan.request.pins).length > 0;
  const warnings = plan.warnings.map(warningText).filter((w): w is string => Boolean(w));
  const categoryNotes = plan.categories.flatMap((c) => (c.outcome.kind === "no-candidates" ? [] : c.notes));
  const focus = profile.concerns.slice(0, 2).map((c) => CONCERN_INFO[c].label.toLowerCase());
  const toBuy = plan.purchases.filter((p) => p.fitsBudget);
  const ownedCount = plan.owned.length;

  return (
    <>
      <PageHeader
        eyebrow="Your plan"
        title="Your routine and shopping list"
        description={
          <>
            For {SKIN_TYPE_INFO[profile.skinType].label.toLowerCase()} skin
            {focus.length > 0 ? `, focusing on ${listFormat(focus)}` : ""}, within {formatINR(plan.budget.budgetPaise)} a month
            {plan.budget.mode === "FLEXIBLE" && plan.budget.flexPercent > 0 ? ` (up to ${plan.budget.flexPercent}% more if needed)` : ""}. Updated{" "}
            {formatDate(saved.createdAt)}.
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/budget">
                <SlidersHorizontalIcon /> Adjust budget
              </Link>
            </Button>
            <RegeneratePlanButton />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="To buy now" value={formatINR(plan.budget.upfrontPaise)} note={`${toBuy.length} product${toBuy.length === 1 ? "" : "s"} that fit this month`} />
        {plan.budget.overspendPaise > 0 ? (
          <StatTile label="Over budget" value={formatINR(plan.budget.overspendPaise)} note="Within your flexible allowance" />
        ) : (
          <StatTile label="Left this month" value={formatINR(plan.budget.remainingPaise)} note={`of ${formatINR(plan.budget.budgetPaise)}`} />
        )}
        <StatTile label="Monthly running cost" value={`≈ ${formatINREstimate(plan.budget.monthlyRoutinePaise)}`} note={ownedCount > 0 ? "Including products you own" : "What it costs to keep the routine going"} />
        <StatTile label="Essential steps covered" value={`${covered} of ${total}`} note="Cleanser, moisturiser and sunscreen" />
      </div>

      {plan.budget.limitation && (
        <div className="mt-4 flex gap-3 rounded-3xl bg-terracotta-soft p-5 text-sm leading-relaxed text-ink" role="note">
          <InfoIcon className="mt-0.5 size-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
          <div>
            <p>{plan.budget.limitation}</p>
            <p className="mt-1">
              <Link href="/budget" className="font-medium text-terracotta-strong underline-offset-4 hover:underline">
                See what a different budget would cover
              </Link>
            </p>
          </div>
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <div>
          <section aria-labelledby="shopping-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="shopping-heading" className="font-display text-[1.75rem] text-ink">
                Shopping list
              </h2>
              {hasPins && <ClearSwapButton category={null}>Undo all swaps</ClearSwapButton>}
            </div>
            {groups.length === 0 ? (
              <p className="mt-4 rounded-3xl border border-line bg-surface p-6 text-sm text-muted-foreground">
                Nothing to buy right now. Every step in your routine is covered by products you own.
              </p>
            ) : (
              groups.map((group) => (
                <div key={group.label} className="mt-6">
                  <div className="flex items-baseline gap-3">
                    <h3 className="text-base font-medium text-ink">{PRIORITY_INFO[group.label].label}</h3>
                    <p className="text-sm text-muted-foreground">{PRIORITY_INFO[group.label].description}</p>
                  </div>
                  <div className="mt-3 space-y-4">
                    {group.items.map((item) => (
                      <PurchaseCard
                        key={`${item.category}-${item.tier}`}
                        item={item}
                        report={reportFor(item.category)}
                        image={images[item.candidate.product.slug] ?? null}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>

          <section aria-labelledby="routine-heading" className="mt-14">
            <h2 id="routine-heading" className="font-display text-[1.75rem] text-ink">
              Your routine
            </h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Products you own come first. Steps you haven&apos;t bought yet are marked.</p>
            <RoutineScheduleView schedule={plan.schedule} />
          </section>

          <LeftOutSteps reports={plan.categories} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Plan summary">
          <SideCard
            title="This month's budget"
            action={
              <Link href="/budget" className="text-sm font-medium text-sage-strong underline-offset-4 hover:underline">
                Planner
              </Link>
            }
          >
            <BudgetSplit budget={plan.budget} purchases={plan.purchases} />
          </SideCard>

          <SideCard
            title="From your collection"
            action={
              <Link href="/inventory" className="text-sm font-medium text-sage-strong underline-offset-4 hover:underline">
                Manage
              </Link>
            }
          >
            {plan.owned.length === 0 ? (
              <div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Already have a cleanser, moisturiser or sunscreen? Add it and we&apos;ll stop suggesting you buy another.
                </p>
                <Button asChild variant="secondary" size="sm" className="mt-3">
                  <Link href="/inventory?add=">
                    <PackagePlusIcon /> Add my products
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {plan.owned.map((o) => (
                  <li key={o.inventoryId} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{CATEGORY_INFO[o.category].label}</p>
                      <p className="text-sm leading-snug font-medium text-ink">{o.product.name}</p>
                    </div>
                    <Badge variant={INVENTORY_STATE_INFO[o.assessment.state].variant}>{INVENTORY_STATE_INFO[o.assessment.state].label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </SideCard>

          {viewer.isGuest && (
            <section className="rounded-3xl bg-sage-wash p-5 sm:p-6">
              <p className="font-medium text-ink">Keep this plan</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                You&apos;re using SkinBudget as a guest. Create a free account and your plan, profile and products move across.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/sign-up">Create account</Link>
              </Button>
            </section>
          )}

          {(warnings.length > 0 || categoryNotes.length > 0) && (
            <SideCard title="Notes on this plan">
              <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                {[...categoryNotes, ...warnings].map((w) => (
                  <li key={w} className="flex gap-2">
                    <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-terracotta-strong" aria-hidden="true" />
                    {w}
                  </li>
                ))}
              </ul>
            </SideCard>
          )}

          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            SkinBudget isn&apos;t medical advice. Fit scores show how well a product matches your answers and the brand&apos;s own
            descriptions. They aren&apos;t clinical ratings.{" "}
            <Link href="/privacy#not-medical" className="underline underline-offset-2">
              More
            </Link>
          </p>
        </aside>
      </div>
    </>
  );
}

function PlanSkeleton() {
  return (
    <div aria-label="Loading your plan" role="status">
      <div className="pt-14 pb-8">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="mt-4 h-11 w-96 max-w-full rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-3xl" />
        ))}
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-4">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
        </div>
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    </div>
  );
}

export default function PlanPage() {
  return (
    <div className="page-container pb-20">
      <Suspense fallback={<PlanSkeleton />}>
        <PlanContent />
      </Suspense>
    </div>
  );
}
