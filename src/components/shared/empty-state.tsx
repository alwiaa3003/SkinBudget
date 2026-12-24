import type { ReactNode } from "react";
import { cn } from "cn";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-3xl border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center",
        className,
      )}
    >
      {icon && (
        <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-sage-soft text-sage-deep [&_svg]:size-5">
          {icon}
        </div>
      )}
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      {description && <div className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
