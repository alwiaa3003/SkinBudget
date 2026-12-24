import Link from "next/link";
import { ArrowUpRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSize } from "@/lib/format";
import { CATEGORY_INFO, CLAIMS, type Claim } from "@/lib/vocabulary";
import type { ProductSummary } from "@/server/catalogue-queries";
import { PriceTag } from "./price-tag";
import { ProductImage } from "./product-image";

/** Up to three short facts worth scanning on a card: SPF, then brand-stated claims. */
function highlights(product: ProductSummary): string[] {
  const out: string[] = [];
  if (product.spf) out.push(`SPF ${product.spf}${product.paRating ? ` ${product.paRating}` : ""}`);
  for (const claim of product.claims) {
    if (claim in CLAIMS) out.push(CLAIMS[claim as Claim]);
  }
  return out.slice(0, 2);
}

export function ProductCard({ product }: { product: ProductSummary }) {
  const actives = product.keyIngredients.slice(0, 2);
  return (
    <article className="group relative flex h-full overflow-hidden rounded-3xl border border-line bg-surface transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-soft sm:flex-col">
      <ProductImage
        image={product.image}
        category={product.category}
        size="sm"
        sizes="(min-width: 1280px) 22rem, (min-width: 640px) 45vw, 7rem"
        className="w-28 shrink-0 self-stretch sm:aspect-[4/3] sm:w-auto sm:p-6"
      />
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{product.brand.name}</p>
        <h3 className="mt-1.5 line-clamp-2 text-[0.95rem] leading-snug font-medium text-ink">
          <Link
            href={`/explore/${product.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {CATEGORY_INFO[product.category].label} · {formatSize(product.sizeValue, product.sizeUnit)}
        </p>

        {actives.length > 0 && (
          <p className="mt-3 line-clamp-2 text-sm text-ink">
            <span className="sr-only">Key ingredients: </span>
            {actives.map((a) => (a.concentration ? `${a.concentration} ${a.name}` : a.name)).join(" · ")}
          </p>
        )}

        {highlights(product).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {highlights(product).map((h) => (
              <Badge key={h} variant="sage">
                {h}
              </Badge>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-4 sm:pt-5">
          <PriceTag price={product.price} sizeValue={product.sizeValue} sizeUnit={product.sizeUnit} />
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-muted transition-colors group-hover:border-sage-strong group-hover:bg-sage-strong group-hover:text-white"
          >
            <ArrowUpRightIcon className="size-4" />
          </span>
        </div>
      </div>
      {/* Visible focus ring for the stretched link. */}
      <span className="pointer-events-none absolute inset-0 rounded-3xl ring-sage-strong group-has-[a:focus-visible]:ring-2" />
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex overflow-hidden rounded-3xl border border-line bg-surface sm:flex-col" aria-hidden="true">
      <Skeleton className="w-28 shrink-0 rounded-none sm:aspect-[4/3] sm:w-auto" />
      <div className="flex-1 space-y-3 p-4 sm:p-5">
        <Skeleton className="h-3 w-20 rounded-full" />
        <Skeleton className="h-4 w-full rounded-full" />
        <Skeleton className="h-4 w-2/3 rounded-full" />
        <Skeleton className="mt-6 h-5 w-16 rounded-full" />
      </div>
    </div>
  );
}
