import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon, PackageOpenIcon } from "lucide-react";
import { AddProductDialog, EditUsageDialog, RemoveItemButton } from "@/components/inventory/inventory-dialogs";
import { INVENTORY_STATE_INFO, packLifeText } from "@/components/plan/plan-format";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import type { PlanResult } from "@/lib/engine/types";
import { formatDate, formatINR, formatINREstimate, formatSize } from "@/lib/format";
import { todayInIndia } from "@/lib/validation/inventory";
import { CATEGORIES, CATEGORY_INFO, type CategoryValue } from "@/lib/vocabulary";
import { getPickerOptions } from "@/server/catalogue";
import { listInventory, type InventoryEntry } from "@/server/inventory";
import { getLatestPlan } from "@/server/plan";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "My products" };

function planRole(entry: InventoryEntry, plan: PlanResult | null): { label: string; detail: string | null; tone: "sage" | "neutral" | "terracotta" } | null {
  if (!plan) return null;
  if (plan.owned.some((o) => o.inventoryId === entry.id)) {
    const replacing = plan.purchases.some((p) => p.replaces?.inventoryId === entry.id);
    return { label: "In your routine", detail: replacing ? "We've suggested a replacement for when it runs out." : null, tone: "sage" };
  }
  for (const report of plan.categories) {
    const unused = report.unusedOwned.find((u) => u.inventoryId === entry.id);
    if (!unused) continue;
    if (unused.why === "conflict") return { label: "Left out of your routine", detail: unused.detail, tone: "terracotta" };
    if (unused.why === "used-up") return { label: "Not in your routine", detail: "It's used up.", tone: "neutral" };
    return { label: "Spare", detail: "You have another one in use for this step.", tone: "neutral" };
  }
  return null;
}

function amountText(entry: InventoryEntry): string {
  const { assessment } = entry;
  if (entry.percentRemaining !== null) {
    if (entry.percentRemaining === 0) return "Used up";
    return `About ${entry.percentRemaining}% left${assessment.daysLeft !== null ? `, roughly ${assessment.daysLeft} days` : ""}`;
  }
  if (assessment.basis === "purchase-date" && assessment.daysLeft !== null) {
    return assessment.daysLeft === 0 ? "May be finished (based on purchase date)" : `Roughly ${assessment.daysLeft} days left (based on purchase date)`;
  }
  return "Amount left not set";
}

function ItemRow({ entry, plan, today }: { entry: InventoryEntry; plan: PlanResult | null; today: string }) {
  const state = INVENTORY_STATE_INFO[entry.assessment.state];
  const role = planRole(entry, plan);
  const toDateInput = (d: Date | null) => (d ? todayInIndia(d) : null);
  return (
    <li className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={state.variant}>{state.label}</Badge>
          {role && <Badge variant={role.tone === "sage" ? "outline" : role.tone === "terracotta" ? "terracotta" : "neutral"}>{role.label}</Badge>}
          {entry.isCustom && <Badge variant="neutral">Added by you</Badge>}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{entry.brandName}</p>
        <p className="text-base leading-snug font-medium text-ink">
          {entry.slug ? (
            <Link href={`/explore/${entry.slug}`} className="hover:underline">
              {entry.name}
            </Link>
          ) : (
            entry.name
          )}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatSize(entry.sizeValue, entry.sizeUnit)} · {amountText(entry)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          A pack lasts {packLifeText(entry.assessment.packDays)} ({entry.assessment.packDaysSource === "user" ? "your estimate" : "our estimate"})
          {entry.purchaseDate ? ` · bought ${formatDate(entry.purchaseDate)}` : ""}
          {entry.cost ? ` · ≈ ${formatINREstimate(entry.cost.monthlyPaise)} a month to keep using` : ""}
        </p>
        {role?.detail && <p className="mt-2 text-sm text-muted-foreground">{role.detail}</p>}
      </div>
      <div className="flex shrink-0 gap-1">
        <EditUsageDialog
          today={today}
          item={{
            id: entry.id,
            name: entry.name,
            percentRemaining: entry.percentRemaining,
            purchaseDate: toDateInput(entry.purchaseDate),
            estimatedUsageDays: entry.estimatedUsageDays,
            estimateDays: entry.assessment.packDays,
          }}
        />
        <RemoveItemButton id={entry.id} name={entry.name} />
      </div>
    </li>
  );
}

async function InventoryContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const addParam = typeof params.add === "string" ? params.add : null;
  const initialCategory = (CATEGORIES as readonly string[]).includes(addParam ?? "") ? (addParam as CategoryValue) : null;

  const viewer = await getViewer();
  const [entries, plan, options] = await Promise.all([
    viewer ? listInventory(db, viewer.id) : Promise.resolve([]),
    viewer ? getLatestPlan(db, viewer.id) : Promise.resolve(null),
    getPickerOptions(),
  ]);
  const today = todayInIndia();
  const ownedIds = entries.map((e) => e.productId);
  // Only one instance may open from the URL: two open modal dialogs hide each other from assistive tech.
  const dialog = (label?: string, variant?: "default" | "outline" | "secondary", openFromUrl = false) => (
    <AddProductDialog
      options={options}
      ownedIds={ownedIds}
      initialCategory={initialCategory}
      defaultOpen={openFromUrl && addParam !== null}
      today={today}
      triggerLabel={label}
      triggerVariant={variant}
    />
  );
  const suggested = plan?.result.purchases.filter((p) => p.fitsBudget) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="My products"
        title="What you already own"
        description="Products here come first in your routine, so we never suggest buying something you already have. Keep the amount left roughly up to date and we'll plan replacements before you run out."
        actions={dialog(undefined, undefined, true)}
      />

      {entries.length === 0 ? (
        <EmptyState
          icon={<PackageOpenIcon />}
          title="No products yet"
          description="Add the cleanser, moisturiser, sunscreen or serum you're using now. Not in our catalogue? You can add it yourself."
          action={dialog("Add my first product")}
        />
      ) : (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
          <div className="space-y-8">
            {CATEGORIES.map((category) => {
              const items = entries.filter((e) => e.category === category);
              if (items.length === 0) return null;
              return (
                <section key={category} aria-labelledby={`inv-${category}`}>
                  <h2 id={`inv-${category}`} className="font-display text-2xl text-ink">
                    {CATEGORY_INFO[category].plural}
                  </h2>
                  <ul className="mt-3 divide-y divide-line rounded-3xl border border-line bg-surface">
                    {items.map((entry) => (
                      <ItemRow key={entry.id} entry={entry} plan={plan?.result ?? null} today={today} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Suggested purchases">
            <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="eyebrow">Suggested to buy</h2>
              {!plan ? (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Build your plan to see what to buy alongside these.
                </p>
              ) : suggested.length === 0 ? (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Nothing to buy this month.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {suggested.map((p) => (
                    <li key={`${p.category}-${p.tier}`} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">{CATEGORY_INFO[p.category].label}</p>
                        <p className="text-sm leading-snug font-medium text-ink">{p.candidate.product.name}</p>
                      </div>
                      <p className="text-sm font-medium text-ink tabular-nums">{formatINR(p.candidate.cost!.upfrontPaise)}</p>
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild variant="outline" size="sm" className="mt-5">
                <Link href={plan ? "/plan" : "/onboarding"}>
                  {plan ? "See your plan" : "Build my plan"} <ArrowRightIcon />
                </Link>
              </Button>
            </section>
            {viewer?.isGuest && (
              <p className="px-1 text-xs leading-relaxed text-muted-foreground">
                You&apos;re using SkinBudget as a guest, so these are saved in this browser only.{" "}
                <Link href="/sign-up" className="underline underline-offset-2">
                  Create an account
                </Link>{" "}
                to keep them.
              </p>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

function InventorySkeleton() {
  return (
    <div aria-label="Loading your products" role="status">
      <div className="pt-14 pb-8">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="mt-4 h-11 w-80 max-w-full rounded-xl" />
      </div>
      <Skeleton className="h-40 rounded-3xl" />
    </div>
  );
}

export default function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  return (
    <div className="page-container pb-20">
      <Suspense fallback={<InventorySkeleton />}>
        <InventoryContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
