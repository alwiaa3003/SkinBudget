import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon, ExternalLinkIcon, InfoIcon } from "lucide-react";
import { FreshnessNote, PriceTag } from "@/components/catalogue/price-tag";
import { ProductPersonalPanel, ProductPersonalPanelSkeleton } from "@/components/catalogue/product-personal-panel";
import { ProductImage, ProductImageCredit } from "@/components/catalogue/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { formatDate, formatINR, formatSize } from "@/lib/format";
import { CATEGORY_INFO, CLAIMS, CONCERN_INFO, SKIN_TYPE_INFO, type Claim } from "@/lib/vocabulary";
import { getProduct, getSizeVariants } from "@/server/catalogue";

export async function generateStaticParams() {
  const products = await db.product.findMany({
    where: { createdById: null, verificationStatus: { in: ["VERIFIED", "UNVERIFIED"] } },
    select: { slug: true },
  });
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/explore/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Product not found" };
  return {
    title: `${product.name}, ${product.brand.name}`,
    description: product.description ?? undefined,
  };
}

const sourceLabel = { BRAND_SITE: "the brand's website", RETAILER: "a retailer", USER_ENTERED: "a user" } as const;

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}

function NotStated() {
  return <span className="text-muted-foreground">Not stated by the brand</span>;
}

const detailGrid = "mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16";

/** Reads the URL param inside Suspense so every product link shares one prefetched shell. */
async function ProductDetails({ params }: { params: PageProps<"/explore/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const variants = await getSizeVariants(product);
  const price = product.price;

  return (
    <div className={detailGrid}>
      <div className="lg:sticky lg:top-24 lg:self-start">
        <ProductImage
          image={product.image}
          category={product.category}
          size="lg"
          sizes="(min-width: 1024px) 40vw, 100vw"
          preload
          className="aspect-square rounded-[2rem]"
        />
        {product.image && <ProductImageCredit image={product.image} className="mt-3 px-1" />}
      </div>

      <div>
        <p className="eyebrow">{product.brand.name}</p>
        <h1 className="mt-3 font-display text-[2.1rem] leading-[1.12] text-ink sm:text-[2.6rem]">{product.name}</h1>
        <p className="mt-2 text-muted-foreground">
          {CATEGORY_INFO[product.category].label} · {formatSize(product.sizeValue, product.sizeUnit)}
        </p>

        <div className="mt-7 rounded-3xl border border-line bg-surface p-6">
          <PriceTag price={price} sizeValue={product.sizeValue} sizeUnit={product.sizeUnit} size="lg" />
          {!price && (
            <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted-foreground">
              SkinBudget doesn&apos;t have a verified price for this product yet, so it isn&apos;t included in
              plans. Check a retailer for the current price.
              {product.sourceUrl && product.verifiedAt && (
                <>
                  {" "}
                  The details below were checked on the brand&apos;s page on {formatDate(product.verifiedAt)}.{" "}
                  <a
                    href={product.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 font-medium text-sage-strong underline-offset-4 hover:underline"
                  >
                    View product page <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </>
              )}
            </p>
          )}
          {price && (
            <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted-foreground">
              {price.verifiedAt ? (
                <>
                  Price checked on {sourceLabel[price.source]} on {formatDate(price.verifiedAt)}.
                </>
              ) : (
                <>This price hasn&apos;t been verified against a source.</>
              )}{" "}
              Prices change often, so confirm before you buy.
              {price.sourceUrl && (
                <>
                  {" "}
                  <a
                    href={price.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 font-medium text-sage-strong underline-offset-4 hover:underline"
                  >
                    View source <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </>
              )}
            </p>
          )}
        </div>

        <Suspense fallback={<ProductPersonalPanelSkeleton />}>
          <ProductPersonalPanel productId={product.id} productName={product.name} />
        </Suspense>

        {variants.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-medium text-ink">Other sizes</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {variants.map((v) => (
                <li key={v.id}>
                  <Link
                    href={`/explore/${v.slug}`}
                    className="flex flex-col rounded-2xl border border-line-strong bg-surface px-4 py-2.5 text-sm transition-colors hover:border-sage-strong"
                  >
                    <span className="font-medium text-ink">{formatSize(v.sizeValue, v.sizeUnit)}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {v.price ? formatINR(v.price.pricePaise) : "Price unavailable"}
                    </span>
                    <FreshnessNote price={v.price} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {product.description && (
          <p className="mt-8 text-base leading-relaxed text-ink">{product.description}</p>
        )}

        <section className="mt-10" aria-labelledby="ingredients-heading">
          <h2 id="ingredients-heading" className="font-display text-2xl text-ink">
            Key ingredients
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">The ingredients the brand highlights, with any stated concentration.</p>
          <ul className="mt-5 grid gap-3">
            {product.keyIngredientDetails.map((ing) => (
              <li key={ing.name} className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-sm font-medium text-ink">
                  {ing.name}
                  {ing.concentration && <span className="ml-2 text-sage-strong">{ing.concentration}</span>}
                </p>
                {ing.description && <p className="mt-1 text-sm text-muted-foreground">{ing.description}</p>}
              </li>
            ))}
          </ul>
          {product.ingredientListStatus !== "FULL" && (
            <p className="mt-4 flex gap-2 rounded-2xl bg-terracotta-soft/70 p-4 text-sm leading-relaxed text-ink">
              <InfoIcon className="mt-0.5 size-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
              <span>
                The full ingredient list wasn&apos;t published on the source we checked, so other ingredients are
                unknown. If you avoid specific ingredients, check the pack before buying.
              </span>
            </p>
          )}
          {product.fullIngredientList && (
            <details className="mt-4 rounded-2xl border border-line bg-surface p-4 text-sm">
              <summary className="cursor-pointer font-medium text-ink">Full ingredient list</summary>
              <p className="mt-3 leading-relaxed text-muted-foreground">{product.fullIngredientList}</p>
            </details>
          )}
        </section>

        <section className="mt-10" aria-labelledby="details-heading">
          <h2 id="details-heading" className="font-display text-2xl text-ink">
            What the brand says
          </h2>
          <dl className="mt-4 border-b border-line">
            <Fact label="Suits skin types">
              {product.suitableSkinTypes.length === 5 ? (
                "All skin types"
              ) : product.suitableSkinTypes.length > 0 ? (
                product.suitableSkinTypes.map((s) => SKIN_TYPE_INFO[s].label).join(", ")
              ) : (
                <NotStated />
              )}
            </Fact>
            <Fact label="Targets">
              {product.targetConcerns.length > 0 ? (
                product.targetConcerns.map((c) => CONCERN_INFO[c].label).join(", ")
              ) : (
                <NotStated />
              )}
            </Fact>
            {product.category === "SUNSCREEN" && (
              <Fact label="Sun protection">
                SPF {product.spf}
                {product.paRating ? ` · ${product.paRating}` : " · PA rating not stated"}
              </Fact>
            )}
            <Fact label="Claims">
              {product.claims.length > 0 ? (
                <span className="flex flex-wrap gap-1.5">
                  {product.claims.map((c) => (
                    <Badge key={c} variant="sage">
                      {CLAIMS[c as Claim] ?? c}
                    </Badge>
                  ))}
                </span>
              ) : (
                <NotStated />
              )}
            </Fact>
            {(product.texture || product.finish) && (
              <Fact label="Texture & finish">
                <span className="capitalize">{[product.texture, product.finish].filter(Boolean).join(" · ")}</span>
              </Fact>
            )}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Shown as stated by the brand. SkinBudget hasn&apos;t tested these claims, and similar ingredients or a
            lower price don&apos;t mean two products will perform the same.
          </p>
        </section>
      </div>
    </div>
  );
}

function ProductDetailSkeleton() {
  return (
    <div className={detailGrid} role="status" aria-label="Loading product">
      <Skeleton className="aspect-square rounded-[2rem]" />
      <div>
        <Skeleton className="h-3 w-28 rounded-full" />
        <Skeleton className="mt-4 h-10 w-4/5 rounded-xl" />
        <Skeleton className="mt-3 h-4 w-40 rounded-full" />
        <Skeleton className="mt-7 h-36 rounded-3xl" />
        <Skeleton className="mt-8 h-20 rounded-2xl" />
      </div>
    </div>
  );
}

export default function ProductPage({ params }: PageProps<"/explore/[slug]">) {
  return (
    <div className="page-container pt-6 sm:pt-10">
      <Button asChild variant="ghost" size="sm" className="-ml-3">
        <Link href="/explore">
          <ArrowLeftIcon /> All products
        </Link>
      </Button>
      <Suspense fallback={<ProductDetailSkeleton />}>
        <ProductDetails params={params} />
      </Suspense>
    </div>
  );
}
