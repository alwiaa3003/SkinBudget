import type { ScoreBreakdown, ScoreComponentKey } from "@/lib/engine/types";
import { COMPONENT_INFO, fitScore } from "./plan-format";

const ORDER: ScoreComponentKey[] = ["skin", "concern", "ingredient", "affordability", "preference"];

/**
 * The five parts of a fit score as a meter list: name, bar and figure per row. Each bar
 * shows the component's own 0–100 value; the weight says how much it counts.
 */
export function ScoreMeters({ score, className }: { score: ScoreBreakdown; className?: string }) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-ink">Fit score {fitScore(score.total)} / 100</p>
        <p className="text-xs text-muted-foreground">How well it matches your answers. Not a clinical rating.</p>
      </div>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Fit score breakdown</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Part</th>
            <th scope="col">Weight</th>
            <th scope="col">Bar</th>
            <th scope="col">Score out of 100</th>
          </tr>
        </thead>
        <tbody>
          {ORDER.map((key) => {
            const c = score.components[key];
            const value = Math.round(c.value * 100);
            return (
              <tr key={key} title={COMPONENT_INFO[key].description}>
                <th scope="row" className="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-muted-foreground">
                  {COMPONENT_INFO[key].label}
                </th>
                <td className="w-12 py-1.5 pr-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {Math.round(c.weight * 100)}%
                </td>
                <td className="w-full py-1.5">
                  <div className="h-1.5 rounded-full bg-sage-soft" aria-hidden="true">
                    <div className="h-full rounded-full bg-sage-strong" style={{ width: `${value}%` }} />
                  </div>
                </td>
                <td className="w-10 py-1.5 pl-3 text-right font-medium text-ink tabular-nums">{value}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">Weight shows how much each part counts towards the score.</p>
    </div>
  );
}
