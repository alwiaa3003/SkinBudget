import { cn } from "cn";
import { formatINR } from "@/lib/format";
import type { BudgetSummary, PurchaseItem } from "@/lib/engine/types";

/**
 * How this month's budget splits between essentials, optional extras and what's left:
 * a thin segmented bar with the figures listed beside it (the list doubles as the
 * table view, so nothing depends on colour or hover). When a flexible allowance is used,
 * the bar's scale extends to the spend and a dashed marker shows where the budget ends.
 */
export function BudgetSplit({
  budget,
  purchases,
  className,
}: {
  budget: BudgetSummary;
  purchases: PurchaseItem[];
  className?: string;
}) {
  const fitting = purchases.filter((p) => p.fitsBudget);
  const essentials = fitting.filter((p) => p.tier !== "optional").reduce((s, p) => s + p.candidate.cost!.upfrontPaise, 0);
  const optional = budget.optionalPaise;
  const left = Math.max(0, budget.remainingPaise);
  const scale = Math.max(budget.budgetPaise, budget.upfrontPaise, 1);
  const pct = (v: number) => `${(v / scale) * 100}%`;

  const parts = [
    { key: "essential", label: "Essentials", value: essentials, swatch: "bg-viz-essential" },
    { key: "optional", label: "Optional extras", value: optional, swatch: "bg-viz-optional" },
    { key: "left", label: budget.overspendPaise > 0 ? "Over budget (flexible allowance)" : "Left this month", value: budget.overspendPaise > 0 ? budget.overspendPaise : left, swatch: budget.overspendPaise > 0 ? "border-2 border-terracotta-strong bg-surface" : "bg-viz-track" },
  ];
  const label = `Budget ${formatINR(budget.budgetPaise)}: ${parts.map((p) => `${p.label} ${formatINR(p.value)}`).join(", ")}`;

  return (
    <div className={className}>
      <div className="relative">
        <div className="flex h-2 gap-0.5" role="img" aria-label={label}>
          {essentials > 0 && <span title={`Essentials: ${formatINR(essentials)}`} className="h-full rounded-full bg-viz-essential" style={{ width: pct(essentials) }} />}
          {optional > 0 && <span title={`Optional extras: ${formatINR(optional)}`} className="h-full rounded-full bg-viz-optional" style={{ width: pct(optional) }} />}
          {left > 0 && <span title={`Left this month: ${formatINR(left)}`} className="h-full flex-1 rounded-full bg-viz-track" />}
        </div>
        {budget.overspendPaise > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -bottom-1.5 border-l-[1.5px] border-dashed border-ink-muted"
            style={{ left: pct(budget.budgetPaise) }}
          />
        )}
      </div>
      <dl className="mt-4 grid gap-2 text-sm">
        {parts.map((part) =>
          part.key === "optional" && part.value === 0 ? null : (
            <div key={part.key} className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", part.swatch)} />
                {part.label}
              </dt>
              <dd className="font-medium text-ink tabular-nums">{formatINR(part.value)}</dd>
            </div>
          ),
        )}
      </dl>
    </div>
  );
}
