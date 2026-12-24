import { MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import type { RoutineSchedule, RoutineStep } from "@/lib/engine/types";
import { CATEGORY_INFO } from "@/lib/vocabulary";

const SOURCE: Record<RoutineStep["source"], { label: string; className: string }> = {
  owned: { label: "You own this", className: "bg-sage-soft text-sage-deep" },
  buy: { label: "New", className: "bg-viz-essential/10 text-[#1b5e33]" },
  optional: { label: "Optional", className: "bg-terracotta-soft text-terracotta-strong" },
  deferred: { label: "Not bought yet", className: "border border-dashed border-line-strong text-muted-foreground" },
};

function Column({ title, icon, steps }: { title: string; icon: React.ReactNode; steps: RoutineStep[] }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-label={`${title} routine`}>
      <h3 className="flex items-center gap-2 font-display text-xl text-ink">
        <span className="flex size-8 items-center justify-center rounded-full bg-canvas text-ink-muted [&_svg]:size-4" aria-hidden="true">
          {icon}
        </span>
        {title}
      </h3>
      {steps.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No steps yet.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {steps.map((step, i) => (
            <li key={`${step.category}-${step.productId}`} className={cn("flex gap-3", step.source === "deferred" && "opacity-80")}>
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-xs font-medium text-ink-muted tabular-nums">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{CATEGORY_INFO[step.category].label}</p>
                <p className="text-sm leading-snug font-medium text-ink">{step.name}</p>
                <span className={cn("mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[0.7rem] font-medium", SOURCE[step.source].className)}>
                  {SOURCE[step.source].label}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function RoutineScheduleView({ schedule }: { schedule: RoutineSchedule }) {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Column title="Morning" icon={<SunIcon />} steps={schedule.AM} />
        <Column title="Evening" icon={<MoonIcon />} steps={schedule.PM} />
      </div>
      <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
        {schedule.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}
