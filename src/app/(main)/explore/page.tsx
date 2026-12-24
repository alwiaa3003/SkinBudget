import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchXIcon } from "lucide-react";
import { CatalogueShell } from "@/components/catalogue/catalogue-shell";
import { ProductCard, ProductCardSkeleton } from "@/components/catalogue/product-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { parseCatalogueSearchParams } from "@/lib/validation/catalogue";
import { getCatalogue, getCatalogueBrands, getCatalogueStats } from "@/server/catalogue";

export const metadata: Metadata = {
  title: "Explore products",
  description: "Browse skincare products available in India, with sourced prices and brand-stated key ingredients.",
};

async function CatalogueIntro() {
  const stats = await getCatalogueStats();
  return (
    <p>
      {stats.total} products from {stats.brands} {stats.brands === 1 ? "brand" : "brands"}, with key ingredients
      as stated by the brand.
      {stats.withVerifiedPrice < stats.total && <> {stats.withVerifiedPrice} have a price checked against a source.</>}
      {stats.lastVerifiedAt && <> Prices last checked {formatDate(stats.lastVerifiedAt)}.</>}
    </p>
  );
}

async function CatalogueResults({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  const filters = parseCatalogueSearchParams(await searchParams);
  const [products, brands] = await Promise.all([getCatalogue(filters), getCatalogueBrands()]);

  return (
    <CatalogueShell filters={filters} brands={brands} resultCount={products.length}>
      {products.length === 0 ? (
        <EmptyState
          icon={<SearchXIcon />}
          title="No products match"
          description="Try removing a filter or searching for an ingredient instead, like “niacinamide”."
          action={
            <Button asChild variant="outline">
              <Link href="/explore">Clear search and filters</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      )}
    </CatalogueShell>
  );
}

function CatalogueSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[17rem_1fr]" aria-label="Loading products">
      <div className="hidden space-y-4 lg:block">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <div>
        <Skeleton className="h-11 rounded-xl" />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <ProductCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Catalogue"
        title="Explore products"
        description={
          <Suspense fallback={<Skeleton className="h-5 w-80 max-w-full rounded-full" />}>
            <CatalogueIntro />
          </Suspense>
        }
      />
      <Suspense fallback={<CatalogueSkeleton />}>
        <CatalogueResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
