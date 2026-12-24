import { AlertCircleIcon, ClockAlertIcon } from "lucide-react";
import { cn } from "cn";
import { formatINR, formatUnitPrice } from "@/lib/format";
import type { ProductPriceView } from "@/server/catalogue-queries";

export function FreshnessNote({ price, className }: { price: ProductPriceView | null; className?: string }) {
  if (!price) {
    return (
      <span className={cn("inline-flex items-center gap-1 text-xs text-terracotta-strong", className)}>
        <AlertCircleIcon className="size-3.5" aria-hidden="true" /> Price unavailable
      </span>
    );
  }
  if (price.freshness === "verified") return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs text-terracotta-strong", className)}>
      {price.freshness === "outdated" ? (
        <>
          <ClockAlertIcon className="size-3.5" aria-hidden="true" /> Price may be outdated
        </>
      ) : (
        <>
          <AlertCircleIcon className="size-3.5" aria-hidden="true" /> Price not verified
        </>
      )}
    </span>
  );
}

export function PriceTag({
  price,
  sizeValue,
  sizeUnit,
  size = "md",
}: {
  price: ProductPriceView | null;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  size?: "md" | "lg";
}) {
  if (!price) return <FreshnessNote price={null} />;
  const unit = formatUnitPrice(price.pricePaise, sizeValue, sizeUnit);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline gap-2">
        <span className={cn("font-medium text-ink tabular-nums", size === "lg" ? "text-3xl" : "text-base")}>
          {formatINR(price.pricePaise)}
        </span>
        {price.mrpPaise && (
          <span className="text-sm text-muted-foreground tabular-nums line-through">
            <span className="sr-only">MRP </span>
            {formatINR(price.mrpPaise)}
          </span>
        )}
      </div>
      {unit && <span className="text-xs text-muted-foreground tabular-nums">{unit}</span>}
      <FreshnessNote price={price} />
    </div>
  );
}
