import { CheckIcon } from "lucide-react";
import { ProductVisual } from "@/components/catalogue/product-visual";

const rows = [
  { label: "Cleanser", status: "Already owned", amount: "₹0", tone: "owned" as const },
  { label: "Sunscreen", status: "Buy first", amount: "₹499", tone: "first" as const },
  { label: "Moisturiser", status: "Buy first", amount: "₹349", tone: "first" as const },
  { label: "Treatment", status: "Optional, when budget allows", amount: "—", tone: "optional" as const },
];

/**
 * Illustrative hero artwork: neutral product silhouettes and an example plan card.
 * It's labelled as illustrative, names no products and uses round example prices.
 */
export function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="relative grid aspect-[5/6] grid-cols-2 grid-rows-2 gap-3 overflow-hidden rounded-[2rem] bg-sage-wash p-3 sm:aspect-[4/4.2]">
        <ProductVisual category="SUNSCREEN" className="rounded-[1.5rem]" />
        <ProductVisual category="CLEANSER" className="row-span-2 rounded-[1.5rem]" size="lg" />
        <ProductVisual category="MOISTURISER" className="rounded-[1.5rem]" />
      </div>

      {/* The card sits over the bottom-left tile so the other two silhouettes stay visible. */}
      <div className="relative -mt-24 mr-10 ml-4 rounded-3xl border border-line bg-surface p-5 shadow-lift sm:absolute sm:-bottom-10 sm:-left-10 sm:m-0 sm:w-80">
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Illustrative example</p>
          <p className="text-xs text-muted-foreground">₹1,000 / month</p>
        </div>
        <ul className="mt-3 divide-y divide-line">
          {rows.map((row, index) => (
            <li key={row.label} className="flex items-center gap-3 py-2.5">
              <span
                aria-hidden="true"
                className={
                  row.tone === "owned"
                    ? "flex size-6 items-center justify-center rounded-full bg-sage-soft text-sage-deep"
                    : row.tone === "optional"
                      ? "flex size-6 items-center justify-center rounded-full border border-dashed border-line-strong text-xs text-muted-foreground"
                      : "flex size-6 items-center justify-center rounded-full bg-terracotta-soft text-xs font-semibold text-terracotta-strong"
                }
              >
                {row.tone === "owned" ? <CheckIcon className="size-3.5" /> : row.tone === "optional" ? "" : index}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-medium text-ink">{row.label}</span>
                <span className="block text-xs text-muted-foreground">{row.status}</span>
              </span>
              <span className="text-sm text-ink tabular-nums">{row.amount}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <div className="flex h-2 overflow-hidden rounded-full bg-viz-track" aria-hidden="true">
            <span className="h-full rounded-full bg-viz-essential" style={{ width: "84.8%" }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            <span className="font-medium text-ink">₹848</span> of ₹1,000 planned · ₹152 left over
          </p>
          <p className="mt-1 text-[0.7rem] text-muted-foreground">Not real products or prices.</p>
        </div>
      </div>
    </div>
  );
}
