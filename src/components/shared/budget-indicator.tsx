import { flexibleCeiling } from "@/lib/budget-scale";
import { formatINR } from "@/lib/format";

/**
 * Visualises a monthly budget. For flexible budgets the allowed overspend is drawn as a
 * hatched extension, so it's always visibly separate from the budget itself.
 */
export function BudgetIndicator({
  monthlyBudgetPaise,
  mode,
  flexPercent,
}: {
  monthlyBudgetPaise: number;
  mode: "STRICT" | "FLEXIBLE";
  flexPercent: number;
}) {
  const rupees = monthlyBudgetPaise / 100;
  const flexible = mode === "FLEXIBLE" && flexPercent > 0;
  const ceiling = flexible ? flexibleCeiling(rupees, flexPercent) : rupees;
  const basePct = (rupees / ceiling) * 100;

  return (
    <div>
      <p className="font-display text-5xl text-ink tabular-nums">
        {formatINR(monthlyBudgetPaise)}
        <span className="ml-2 font-sans text-base text-muted-foreground">/ month</span>
      </p>
      <div
        className="mt-5 flex h-3 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={
          flexible
            ? `Budget ${formatINR(monthlyBudgetPaise)}, with up to ${flexPercent}% extra allowed, to ${formatINR(ceiling * 100)}`
            : `Strict budget of ${formatINR(monthlyBudgetPaise)}`
        }
      >
        <span className="h-full rounded-l-full bg-sage-strong" style={{ width: `${basePct}%` }} />
        {flexible && (
          <span
            className="h-full flex-1 border-l-2 border-canvas"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, var(--sb-terracotta) 0 4px, var(--sb-terracotta-soft) 4px 8px)",
            }}
          />
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-sage-strong" aria-hidden="true" />
          {mode === "STRICT" ? "Strict limit, never exceeded" : "Your budget"}
        </span>
        {flexible && (
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-terracotta" aria-hidden="true" />
            Up to {flexPercent}% extra ({formatINR(ceiling * 100)} max)
          </span>
        )}
      </div>
    </div>
  );
}
