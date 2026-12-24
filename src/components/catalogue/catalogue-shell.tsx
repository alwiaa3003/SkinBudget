"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Loader2Icon, SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ChipGroup, SelectionChip } from "@/components/shared/selection";
import {
  CATALOGUE_SORT_LABELS,
  CATALOGUE_SORTS,
  catalogueFiltersToQuery,
  countActiveFilters,
  DEFAULT_CATALOGUE_FILTERS,
  type CatalogueFilters,
  type CatalogueSort,
} from "@/lib/validation/catalogue";
import {
  CATEGORIES,
  CATEGORY_INFO,
  CLAIM_KEYS,
  CLAIMS,
  CONCERN_INFO,
  CONCERNS,
  PRODUCT_SKIN_TYPES,
  SKIN_TYPE_INFO,
} from "@/lib/vocabulary";
import type { CatalogueBrand } from "@/server/catalogue-queries";

const PRICE_CAPS = [300, 500, 750, 1000];

function useFilterNavigation(filters: CatalogueFilters) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const apply = (next: Partial<CatalogueFilters>) => {
    const merged = { ...filters, ...next };
    startTransition(() => {
      router.replace(`${pathname}${catalogueFiltersToQuery(merged)}`, { scroll: false });
    });
  };
  return { apply, isPending };
}

function FilterSection({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="border-t border-line pt-5 first:border-t-0 first:pt-0">
      <p id={id} className="mb-3 text-sm font-medium text-ink">
        {title}
      </p>
      {children}
      {note && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{note}</p>}
    </div>
  );
}

function FilterPanel({
  filters,
  brands,
  apply,
}: {
  filters: CatalogueFilters;
  brands: CatalogueBrand[];
  apply: (n: Partial<CatalogueFilters>) => void;
}) {
  return (
    <div className="space-y-5">
      <FilterSection title="Category">
        <ChipGroup label="Category">
          <SelectionChip selected={filters.category === null} onToggle={() => apply({ category: null })}>
            All
          </SelectionChip>
          {CATEGORIES.map((c) => (
            <SelectionChip
              key={c}
              selected={filters.category === c}
              onToggle={() => apply({ category: filters.category === c ? null : c })}
            >
              {CATEGORY_INFO[c].plural}
            </SelectionChip>
          ))}
        </ChipGroup>
      </FilterSection>

      {brands.length > 1 && (
        <FilterSection title="Brand">
          <ChipGroup label="Brand">
            <SelectionChip selected={filters.brand === null} onToggle={() => apply({ brand: null })}>
              All
            </SelectionChip>
            {brands.map((b) => (
              <SelectionChip
                key={b.slug}
                selected={filters.brand === b.slug}
                onToggle={() => apply({ brand: filters.brand === b.slug ? null : b.slug })}
              >
                {b.name}
              </SelectionChip>
            ))}
          </ChipGroup>
        </FilterSection>
      )}

      <FilterSection title="Skin type" note="As stated by the brand. Many products don't say, so this narrows results a lot.">
        <ChipGroup label="Skin type">
          {PRODUCT_SKIN_TYPES.map((s) => (
            <SelectionChip
              key={s}
              selected={filters.skinType === s}
              onToggle={() => apply({ skinType: filters.skinType === s ? null : s })}
            >
              {SKIN_TYPE_INFO[s].label}
            </SelectionChip>
          ))}
        </ChipGroup>
      </FilterSection>

      <FilterSection title="Concern" note="Concerns the brand says a product targets.">
        <ChipGroup label="Concern">
          {CONCERNS.map((c) => (
            <SelectionChip
              key={c}
              selected={filters.concern === c}
              onToggle={() => apply({ concern: filters.concern === c ? null : c })}
            >
              {CONCERN_INFO[c].label}
            </SelectionChip>
          ))}
        </ChipGroup>
      </FilterSection>

      <FilterSection title="Price">
        <ChipGroup label="Maximum price">
          {PRICE_CAPS.map((cap) => (
            <SelectionChip
              key={cap}
              selected={filters.maxPriceRupees === cap}
              onToggle={() => apply({ maxPriceRupees: filters.maxPriceRupees === cap ? null : cap })}
            >
              Up to ₹{cap.toLocaleString("en-IN")}
            </SelectionChip>
          ))}
        </ChipGroup>
      </FilterSection>

      <FilterSection title="Brand states" note="Claims are the brand's own. SkinBudget hasn't tested them.">
        <div className="grid gap-3">
          {CLAIM_KEYS.map((claim) => {
            const id = `claim-${claim}`;
            const checked = filters.claims.includes(claim);
            return (
              <div key={claim} className="flex items-center gap-3">
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={(value) =>
                    apply({
                      claims: value ? [...filters.claims, claim] : filters.claims.filter((c) => c !== claim),
                    })
                  }
                />
                <Label htmlFor={id} className="text-sm font-normal text-ink">
                  {CLAIMS[claim]}
                </Label>
              </div>
            );
          })}
        </div>
      </FilterSection>
    </div>
  );
}

function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  // The last query this box sent. Lets us tell our own URL updates apart from external
  // ones (e.g. "Clear all"), so we never overwrite what the user is still typing.
  const [submitted, setSubmitted] = useState(value);
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    if (value !== submitted) {
      setText(value);
      setSubmitted(value);
    }
  }

  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });

  // Debounce typing so we don't navigate on every keystroke.
  useEffect(() => {
    const query = text.trim();
    if (query === submitted) return;
    const timer = setTimeout(() => {
      setSubmitted(query);
      onSearchRef.current(query);
    }, 350);
    return () => clearTimeout(timer);
  }, [text, submitted]);

  return (
    <form
      role="search"
      className="relative flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        const query = text.trim();
        setSubmitted(query);
        onSearch(query);
      }}
    >
      <label htmlFor="catalogue-search" className="sr-only">
        Search products, brands or ingredients
      </label>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="catalogue-search"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search products or ingredients"
        className="pl-10"
        maxLength={80}
        autoComplete="off"
      />
    </form>
  );
}

export function CatalogueShell({
  filters,
  brands,
  resultCount,
  children,
}: {
  filters: CatalogueFilters;
  /** Brands with products in the catalogue, for the brand filter. */
  brands: CatalogueBrand[];
  resultCount: number;
  children: ReactNode;
}) {
  const { apply, isPending } = useFilterNavigation(filters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const active = countActiveFilters(filters);
  const hasAnyFilter = active > 0 || filters.q !== "";

  return (
    <div className="grid gap-10 lg:grid-cols-[17rem_1fr]">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2 pb-8">
          <FilterPanel filters={filters} brands={brands} apply={apply} />
        </div>
      </aside>

      <section aria-labelledby="results-heading" className="min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchBox value={filters.q} onSearch={(q) => apply({ q })} />
          <div className="flex gap-3">
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" className="flex-1 lg:hidden">
                  <SlidersHorizontalIcon /> Filters
                  {active > 0 && (
                    <span className="flex size-5 items-center justify-center rounded-full bg-sage-strong text-[0.7rem] text-white">
                      {active}
                    </span>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="max-h-[85vh] gap-0 rounded-t-3xl bg-canvas p-0">
                <SheetHeader className="border-b border-line px-5 py-4">
                  <SheetTitle className="font-display text-xl font-normal">Filters</SheetTitle>
                  <SheetDescription>Results update as you choose.</SheetDescription>
                </SheetHeader>
                <div className="overflow-y-auto px-5 py-5">
                  <FilterPanel filters={filters} brands={brands} apply={apply} />
                </div>
                <SheetFooter className="flex-row border-t border-line px-5 py-4">
                  <Button
                    variant="ghost"
                    className="flex-1"
                    disabled={active === 0}
                    onClick={() => apply({ ...DEFAULT_CATALOGUE_FILTERS, q: filters.q, sort: filters.sort })}
                  >
                    Clear filters
                  </Button>
                  <Button className="flex-1" onClick={() => setSheetOpen(false)}>
                    Show {resultCount} {resultCount === 1 ? "product" : "products"}
                  </Button>
                </SheetFooter>
              </SheetContent>
            </Sheet>

            <Select value={filters.sort} onValueChange={(sort) => apply({ sort: sort as CatalogueSort })}>
              <SelectTrigger className="flex-1 sm:w-52" aria-label="Sort products">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="end">
                {CATALOGUE_SORTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {CATALOGUE_SORT_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-5 flex min-h-9 flex-wrap items-center justify-between gap-3">
          <p id="results-heading" className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            {isPending && <Loader2Icon className="size-4 animate-spin text-sage-strong" aria-hidden="true" />}
            {isPending ? "Updating…" : `${resultCount} ${resultCount === 1 ? "product" : "products"}`}
            {filters.q && !isPending && (
              <>
                {" "}
                for <span className="font-medium text-ink">&ldquo;{filters.q}&rdquo;</span>
              </>
            )}
          </p>
          {hasAnyFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => apply({ ...DEFAULT_CATALOGUE_FILTERS, sort: filters.sort })}
            >
              <XIcon /> Clear all
            </Button>
          )}
        </div>

        <div className={cn("mt-4 transition-opacity duration-200", isPending && "opacity-60")} aria-busy={isPending}>
          {children}
        </div>
      </section>
    </div>
  );
}
