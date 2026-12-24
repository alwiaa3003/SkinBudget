import { cn } from "cn";

/** "Step 2 of 6 · Skin type" with a segmented progress bar. */
export function StepIndicator({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-ink">
          Step {current + 1} of {steps.length}
        </span>{" "}
        · {steps[current]}
      </p>
      <ol className="mt-3 flex gap-1.5" aria-label="Progress">
        {steps.map((label, index) => (
          <li key={label} className="flex-1">
            <span
              className={cn(
                "block h-1.5 rounded-full transition-colors duration-300",
                index < current && "bg-sage-strong",
                index === current && "bg-sage",
                index > current && "bg-line",
              )}
            />
            <span className="sr-only">
              {label}: {index < current ? "done" : index === current ? "current step" : "not started"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
