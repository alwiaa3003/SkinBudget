import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { ColumnsIcon, XIcon } from "lucide-react";
import { ProductImage } from "@/components/catalogue/product-image";
import { ComparePicker } from "@/components/compare/compare-picker";
import { SwapButton } from "@/components/plan/plan-controls";
import { fitScore } from "@/components/plan/plan-format";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { compareHref, parseCompareIds } from "@/lib/compare";
import { db } from "@/lib/db";
import { resolveConfig } from "@/lib/engine/config";
import { costSnapshot, unitPricePaise } from "@/lib/engine/costs";
import { describeExclusion, preferenceLabel } from "@/lib/engine/explain";
import { assessProductFit } from "@/lib/engine/fit";
import type { EngineProduct } from "@/lib/engine/types";
import { formatDate, formatINR, formatINREstimate, formatSize } from "@/lib/format";
import { getPriceFreshness } from "@/lib/pricing";
import { CATEGORY_INFO, CLAIMS, CONCERN_INFO, SKIN_TYPE_INFO, type Claim } from "@/lib/vocabulary";
import { getCatalogueImages, getEngineCatalogue, getPickerOptions } from "@/server/catalogue";
import { getLatestPlan } from "@/server/plan";
import { getProfileAndBudget } from "@/server/profile";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Compare products" };

function Row({ label, cells }: { label: string; cells: ReactNode[] }) {
  return (
    <tr className="border-t border-line align-top">
      <th scope="row" className="sticky left-0 z-10 w-36 bg-surface py-4 pr-4 text-left text-xs font-medium text-muted-foreground sm:w-44">
        {label}
      </th>
      {cells.map((cell, i) => (
        <td key={i} className="min-w-[11rem] py-4 pr-5 text-sm text-ink">
          {cell}
        </td>
      ))}
    </tr>
  );
}

const dash = <span className="text-muted-foreground">Not stated</span>;

async function CompareContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const ids = parseCompareIds(params.ids);
  const [catalogue, options, viewer, images] = await Promise.all([
    getEngineCatalogue(),
    getPickerOptions(),
    getViewer(),
    getCatalogueImages(),
  ]);
  const products = ids.map((id) => catalogue.find((p) => p.id === id)).filter((p): p is EngineProduct => Boolean(p));
  const { profile, budget } = viewer ? await getProfileAndBudget(db, viewer.id) : { profile: null, budget: null };
  const plan = viewer ? await getLatestPlan(db, viewer.id) : null;
  const config = resolveConfig();
  await io();
  const now = new Date();
  const idsInView = products.map((p) => p.id);
  const without = (id: string) => compareHref(idsInView.filter((x) => x !== id));

  const fits = products.map((p) =>
    profile && budget ? assessProductFit(p, { catalogue, profile, budgetPaise: budget.monthlyBudgetPaise, now, config }) : null,
  );

  return (
    <>
      <PageHeader
        eyebrow="Compare"
        title="Compare products side by side"
        description="Prices, sizes and the facts each brand publishes, next to each other. We compare listed facts only and never claim two products are equivalent."
      />

      <ComparePicker options={options} ids={idsInView} />

      {products.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<ColumnsIcon />}
          title="Nothing to compare yet"
          description="Search above, or open the alternatives on your plan and choose “Compare side by side”."
          action={
            <Button asChild variant="outline">
              <Link href="/explore">Browse products</Link>
            </Button>
          }
        />
      ) : (
        <div className="relative mt-6 overflow-x-auto rounded-3xl border border-line bg-surface px-5 pb-2 sm:px-6">
          <table className="w-full border-collapse">
            <caption className="sr-only">Product comparison</caption>
            <thead>
              <tr className="align-top">
                <td className="sticky left-0 z-10 bg-surface" />
                {products.map((p) => (
                  <th key={p.id} scope="col" className="min-w-[11rem] py-5 pr-5 text-left font-normal">
                    <ProductImage
                      image={images[p.slug] ?? null}
                      category={p.category}
                      size="sm"
                      sizes="11rem"
                      className="mb-3 aspect-[4/3] w-full max-w-44 rounded-2xl"
                    />
                    <p className="text-xs text-muted-foreground">{p.brandName}</p>
                    <p className="mt-0.5 text-sm leading-snug font-medium text-ink">
                      <Link href={`/explore/${p.slug}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </p>
                    <Link href={without(p.id)} scroll={false} className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-ink">
                      <XIcon className="size-3" aria-hidden="true" /> Remove <span className="sr-only">{p.name}</span>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="Category" cells={products.map((p) => CATEGORY_INFO[p.category].label)} />
              <Row
                label="Price"
                cells={products.map((p) =>
                  p.price ? (
                    <>
                      <span className="font-medium tabular-nums">{formatINR(p.price.pricePaise)}</span>
                      {p.price.mrpPaise && <span className="ml-2 text-muted-foreground line-through tabular-nums">{formatINR(p.price.mrpPaise)}</span>}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {p.price.verifiedAt
                          ? `${getPriceFreshness(new Date(p.price.verifiedAt), now) === "outdated" ? "Last checked" : "Checked"} ${formatDate(new Date(p.price.verifiedAt))}`
                          : "Not verified"}
                      </span>
                    </>
                  ) : (
                    dash
                  ),
                )}
              />
              <Row label="Size" cells={products.map((p) => formatSize(p.sizeValue, p.sizeUnit))} />
              <Row
                label="Price per ml / g"
                cells={products.map((p) => (p.price ? <span key={p.id} className="tabular-nums">₹{(unitPricePaise(p.price.pricePaise, p.sizeValue) / 100).toFixed(2)}</span> : dash))}
              />
              <Row
                label="Monthly cost (estimate)"
                cells={products.map((p) => {
                  if (!p.price) return dash;
                  const cost = costSnapshot(p, p.price.pricePaise, config);
                  return (
                    <>
                      <span className="tabular-nums">≈ {formatINREstimate(cost.monthlyPaise)}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">A pack lasts about {cost.packDays} days</span>
                    </>
                  );
                })}
              />
              <Row
                label="Key ingredients"
                cells={products.map((p) => {
                  const key = p.ingredients.filter((i) => i.isKey);
                  return key.length === 0 ? dash : key.map((i) => (i.concentration ? `${i.concentration} ${i.name}` : i.name)).join(", ");
                })}
              />
              <Row
                label="Ingredient list"
                cells={products.map((p) =>
                  p.ingredientListStatus === "FULL" ? "Full list recorded" : p.ingredientListStatus === "KEY_ONLY" ? "Key ingredients only" : "Not available",
                )}
              />
              <Row
                label="Brand states"
                cells={products.map((p) => (p.claims.length === 0 ? dash : p.claims.map((c) => CLAIMS[c as Claim] ?? c).join(", ")))}
              />
              <Row
                label="Texture and finish"
                cells={products.map((p) => (p.texture || p.finish ? <span key={p.id} className="capitalize">{[p.texture, p.finish].filter(Boolean).join(", ")}</span> : dash))}
              />
              {products.some((p) => p.spf) && <Row label="Sun protection" cells={products.map((p) => (p.spf ? `SPF ${p.spf}` : "—"))} />}
              <Row
                label="Skin types (brand)"
                cells={products.map((p) =>
                  p.suitableSkinTypes.length === 0 ? dash : p.suitableSkinTypes.length >= 5 ? "All skin types" : p.suitableSkinTypes.map((s) => SKIN_TYPE_INFO[s].label).join(", "),
                )}
              />
              <Row
                label="Targets (brand)"
                cells={products.map((p) => (p.targetConcerns.length === 0 ? dash : p.targetConcerns.map((c) => CONCERN_INFO[c].label).join(", ")))}
              />
              {fits.some(Boolean) && (
                <Row
                  label="Fit with your profile"
                  cells={fits.map((fit, i) => {
                    if (!fit) return dash;
                    if (fit.excluded.length > 0) {
                      return <span key={i} className="text-terracotta-strong">{describeExclusion(fit.excluded[0]!)}</span>;
                    }
                    const met = fit.scored.preferences.filter((x) => x.verdict === "met").map((x) => preferenceLabel(x.preference));
                    const missed = fit.scored.preferences.filter((x) => x.verdict === "missed").map((x) => preferenceLabel(x.preference));
                    const product = products[i]!;
                    const shown = plan?.result.purchases.find((x) => x.category === product.category);
                    const canSwap = Boolean(shown) && shown!.candidate.product.id !== product.id;
                    return (
                      <div key={i} className="space-y-2">
                        <span className="inline-flex rounded-md border border-sage-line bg-sage-soft px-2 py-0.5 text-xs font-medium text-sage-deep">Fit {fitScore(fit.scored.breakdown.total)}</span>
                        {met.length > 0 && <p className="text-xs text-muted-foreground">Meets: {met.join(", ")}</p>}
                        {missed.length > 0 && <p className="text-xs text-muted-foreground">Doesn&apos;t meet: {missed.join(", ")}</p>}
                        {shown?.candidate.product.id === product.id && <p className="text-xs font-medium text-sage-deep">In your plan</p>}
                        {canSwap && <SwapButton category={product.category} productId={product.id} productName={product.name} />}
                      </div>
                    );
                  })}
                />
              )}
            </tbody>
          </table>
          {!profile && (
            <p className="border-t border-line py-4 text-sm text-muted-foreground">
              <Link href="/onboarding" className="font-medium text-sage-strong underline-offset-4 hover:underline">
                Set up your profile
              </Link>{" "}
              to see how each one fits you.
            </p>
          )}
        </div>
      )}
    </>
  );
}

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <div className="page-container pb-20">
      <Suspense
        fallback={
          <div role="status" aria-label="Loading comparison">
            <div className="pt-14 pb-8">
              <Skeleton className="h-11 w-96 max-w-full rounded-xl" />
            </div>
            <Skeleton className="h-96 rounded-3xl" />
          </div>
        }
      >
        <CompareContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
