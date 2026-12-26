import Link from "next/link";
import { ChevronDownIcon, ClockAlertIcon, InfoIcon, PackageCheckIcon } from "lucide-react";
import { ProductImage } from "@/components/catalogue/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatINR, formatINREstimate, formatSize } from "@/lib/format";
import type { Alternative, CategoryReport, Explanation, PurchaseItem, ScoredProduct } from "@/lib/engine/types";
import { CATEGORY_INFO } from "@/lib/vocabulary";
import type { ProductImageView } from "@/server/catalogue-queries";
import { ClearSwapButton, SkipStepButton, SwapButton } from "./plan-controls";
import { fitScore, packLifeText } from "./plan-format";
import { ScoreMeters } from "./score-meters";

function unitText(p: ScoredProduct): string | null {
  if (!p.cost) return null;
  return `₹${(p.cost.unitPaise / 100).toFixed(2)} / ${p.product.sizeUnit === "ML" ? "ml" : "g"}`;
}

export function PriceProvenance({ candidate }: { candidate: ScoredProduct }) {
  const price = candidate.price;
  if (!price) return null;
  if (!price.verifiedAt) return <p className="text-xs text-muted-foreground">Price not verified.</p>;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {price.freshness === "outdated" && <ClockAlertIcon className="size-3.5 text-terracotta-strong" aria-hidden="true" />}
      {price.freshness === "outdated" ? "Last checked" : "Price checked"} {formatDate(new Date(price.verifiedAt))}
      {price.freshness === "outdated" ? ". It may have changed." : ""}
    </p>
  );
}

export function ExplanationBody({ explanation, candidate }: { explanation: Explanation; candidate: ScoredProduct }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-10">
      <div className="space-y-4">
        {explanation.reasons.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-ink">Why we picked it</h4>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              {explanation.reasons.map((r) => (
                <li key={r} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-sage-strong" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
        {explanation.cautions.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-ink">Good to know</h4>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              {explanation.cautions.map((c) => (
                <li key={c} className="flex gap-2">
                  <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-terracotta-strong" aria-hidden="true" />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
        {candidate.cost && (
          <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-muted p-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Upfront</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">{formatINR(candidate.cost.upfrontPaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Per month</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">≈ {formatINREstimate(candidate.cost.monthlyPaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Unit price</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">{unitText(candidate)}</dd>
            </div>
            <p className="col-span-3 text-xs text-muted-foreground">
              A pack lasts {packLifeText(candidate.cost.packDays)} at typical use
              {candidate.cost.packDaysSource === "user" ? " (your estimate)" : " (our estimate)"}.
            </p>
          </dl>
        )}
      </div>
      <ScoreMeters score={candidate.score} />
    </div>
  );
}

const FIT_TEXT: Record<Alternative["fit"], string> = {
  "within-budget": "Fits your budget",
  "within-flex": "Fits with your flexible allowance",
  "over-budget": "Over budget",
};

function AlternativesList({ item, report }: { item: PurchaseItem; report: CategoryReport }) {
  const compareIds = [item.candidate.product.id, ...report.alternatives.slice(0, 3).map((a) => a.candidate.product.id)];
  return (
    <div className="px-5 pb-5 sm:px-6">
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {report.alternatives.map((alt) => (
          <li key={alt.candidate.product.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">
                <Link href={`/explore/${alt.candidate.product.slug}`} className="hover:underline">
                  {alt.candidate.product.name}
                </Link>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatSize(alt.candidate.product.sizeValue, alt.candidate.product.sizeUnit)} · {unitText(alt.candidate)} · Fit{" "}
                {fitScore(alt.candidate.score.total)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{alt.explanation.summary}</p>
            </div>
            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <div className="text-right">
                <p className="text-sm font-medium text-ink tabular-nums">{formatINR(alt.candidate.cost!.upfrontPaise)}</p>
                <p className={alt.fit === "over-budget" ? "text-xs text-terracotta-strong" : "text-xs text-muted-foreground"}>
                  {FIT_TEXT[alt.fit]}
                </p>
              </div>
              <SwapButton category={item.category} productId={alt.candidate.product.id} productName={alt.candidate.product.name} />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Alternatives are compared on listed facts only. We don&apos;t claim any two products are equivalent.</p>
        <Button asChild variant="link" size="sm">
          <Link href={`/compare?ids=${compareIds.join(",")}`}>Compare side by side</Link>
        </Button>
      </div>
    </div>
  );
}

function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-medium text-ink hover:bg-muted sm:px-6 [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="pb-1">{children}</div>
    </details>
  );
}

export function PurchaseCard({
  item,
  report,
  image = null,
}: {
  item: PurchaseItem;
  report: CategoryReport | undefined;
  image?: ProductImageView | null;
}) {
  const { candidate } = item;
  const label = CATEGORY_INFO[item.category].label.toLowerCase();
  return (
    <article className="overflow-hidden rounded-3xl border border-line bg-surface" aria-labelledby={`purchase-${item.category}`}>
      <div className="flex gap-4 p-5 sm:gap-5 sm:p-6">
        <ProductImage
          image={image}
          category={item.category}
          size="sm"
          sizes="5rem"
          className="hidden size-20 shrink-0 rounded-2xl sm:flex"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral">{CATEGORY_INFO[item.category].label}</Badge>
            {item.pinned && <Badge variant="outline">Your choice</Badge>}
            {item.replaces && <Badge variant="terracotta">Replace soon</Badge>}
            {!item.fitsBudget && <Badge variant="terracotta">Not this month</Badge>}
            {item.usesFlex && <Badge variant="terracotta">Uses flexible allowance</Badge>}
          </div>
          <h3 id={`purchase-${item.category}`} className="mt-2.5 text-base leading-snug font-medium text-ink">
            <Link href={`/explore/${candidate.product.slug}`} className="hover:underline">
              {candidate.product.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {candidate.product.brandName} · {formatSize(candidate.product.sizeValue, candidate.product.sizeUnit)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink">{item.explanation.summary}</p>
          {!item.fitsBudget && item.explanation.reasons[0] && (
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.explanation.reasons[0]}</p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-medium text-ink">{formatINR(candidate.cost!.upfrontPaise)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">≈ {formatINREstimate(candidate.cost!.monthlyPaise)} / month</p>
          <p className="mt-2 inline-flex rounded-md border border-sage-line bg-sage-soft px-2 py-0.5 text-xs font-medium text-sage-deep">
            Fit {fitScore(candidate.score.total)}
          </p>
          {item.shortfallPaise !== null && item.shortfallPaise > 0 && (
            <p className="mt-2 text-xs text-terracotta-strong">{formatINR(item.shortfallPaise)} short</p>
          )}
        </div>
      </div>

      <Disclosure summary="Why this pick">
        <div className="px-5 pb-5 sm:px-6">
          <ExplanationBody explanation={item.explanation} candidate={candidate} />
          <div className="mt-4">
            <PriceProvenance candidate={candidate} />
          </div>
        </div>
      </Disclosure>

      {report && report.alternatives.length > 0 && (
        <Disclosure summary={`${report.alternatives.length} alternative${report.alternatives.length === 1 ? "" : "s"}`}>
          <AlternativesList item={item} report={report} />
        </Disclosure>
      )}

      <footer className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-2 sm:px-4">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/inventory?add=${item.category}`}>
            <PackageCheckIcon /> I already have one
            <span className="sr-only">: {label}</span>
          </Link>
        </Button>
        {item.tier !== "replacement" && <SkipStepButton category={item.category} skipped label={label} />}
        {item.pinned && <ClearSwapButton category={item.category} />}
      </footer>
    </article>
  );
}
