import { cn } from "cn";
import type { CategoryValue } from "@/lib/vocabulary";

/**
 * Neutral, consistent placeholder artwork for products. SkinBudget doesn't show product
 * photography it can't verify, so every product gets a simple category silhouette instead.
 */
const tint: Record<CategoryValue, string> = {
  CLEANSER: "bg-sage-wash",
  MOISTURISER: "bg-terracotta-soft/70",
  SUNSCREEN: "bg-[#f3efe6]",
  TREATMENT: "bg-sage-soft",
};

function Silhouette({ category }: { category: CategoryValue }) {
  const body = "var(--sb-surface)";
  const line = "var(--sb-line-strong)";
  const accent = category === "MOISTURISER" || category === "SUNSCREEN" ? "var(--sb-terracotta)" : "var(--sb-sage)";

  switch (category) {
    case "CLEANSER":
      return (
        <svg viewBox="0 0 120 160" className="h-full w-auto" aria-hidden="true">
          <rect x="52" y="14" width="16" height="10" rx="2" fill={line} />
          <path d="M56 14V6h22v6" stroke={line} strokeWidth="5" fill="none" strokeLinecap="round" />
          <rect x="46" y="24" width="28" height="14" rx="3" fill={body} stroke={line} />
          <rect x="34" y="38" width="52" height="110" rx="14" fill={body} stroke={line} />
          <rect x="44" y="76" width="32" height="3" rx="1.5" fill={accent} />
          <rect x="44" y="84" width="22" height="3" rx="1.5" fill={line} />
        </svg>
      );
    case "MOISTURISER":
      return (
        <svg viewBox="0 0 160 120" className="h-[70%] w-auto" aria-hidden="true">
          <rect x="30" y="22" width="100" height="22" rx="8" fill={accent} opacity="0.85" />
          <rect x="24" y="42" width="112" height="62" rx="16" fill={body} stroke={line} />
          <rect x="54" y="68" width="52" height="3" rx="1.5" fill={accent} />
          <rect x="62" y="76" width="36" height="3" rx="1.5" fill={line} />
        </svg>
      );
    case "SUNSCREEN":
      return (
        <svg viewBox="0 0 120 170" className="h-full w-auto" aria-hidden="true">
          <path d="M30 16h60l-6 112H36L30 16Z" fill={body} stroke={line} strokeLinejoin="round" />
          <rect x="28" y="10" width="64" height="8" rx="2" fill={line} />
          <rect x="42" y="128" width="36" height="30" rx="6" fill={accent} opacity="0.85" />
          <circle cx="60" cy="58" r="11" fill="none" stroke={accent} strokeWidth="3" />
          <rect x="47" y="80" width="26" height="3" rx="1.5" fill={line} />
        </svg>
      );
    case "TREATMENT":
      return (
        <svg viewBox="0 0 120 170" className="h-full w-auto" aria-hidden="true">
          <rect x="52" y="8" width="16" height="22" rx="8" fill={accent} opacity="0.9" />
          <rect x="46" y="30" width="28" height="16" rx="3" fill={line} />
          <rect x="34" y="46" width="52" height="112" rx="10" fill={body} stroke={line} />
          <rect x="44" y="92" width="32" height="3" rx="1.5" fill={accent} />
          <rect x="48" y="100" width="24" height="3" rx="1.5" fill={line} />
        </svg>
      );
  }
}

export function ProductVisual({
  category,
  className,
  size = "md",
}: {
  category: CategoryValue;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <div
      role="img"
      aria-label="Product photo not available"
      className={cn(
        "flex items-center justify-center overflow-hidden",
        tint[category],
        size === "sm" && "p-3",
        size === "md" && "p-6",
        size === "lg" && "p-10",
        className,
      )}
    >
      <Silhouette category={category} />
    </div>
  );
}
