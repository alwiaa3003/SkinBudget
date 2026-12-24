"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { compareHref, MAX_COMPARE } from "@/lib/compare";
import { formatINR, formatSize } from "@/lib/format";
import { CATEGORY_INFO, type CategoryValue } from "@/lib/vocabulary";

export interface CompareOption {
  id: string;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  pricePaise: number | null;
}

/** Search the catalogue and add a product to the comparison (kept in the URL). */
export function ComparePicker({ options, ids }: { options: CompareOption[]; ids: string[] }) {
  const router = useRouter();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const full = ids.length >= MAX_COMPARE;
  const category = options.find((o) => o.id === ids[0])?.category ?? null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Suggest same-category products first when nothing is typed.
      return category ? options.filter((o) => o.category === category && !ids.includes(o.id)).slice(0, 6) : [];
    }
    return options.filter((o) => !ids.includes(o.id) && `${o.brandName} ${o.name}`.toLowerCase().includes(q)).slice(0, 8);
  }, [options, query, ids, category]);

  const add = (id: string) => {
    setQuery("");
    router.push(compareHref([...ids, id]), { scroll: false });
  };

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <Label htmlFor={inputId} className="text-sm font-medium text-ink">
        {full ? `You can compare up to ${MAX_COMPARE} products. Remove one to add another.` : "Add a product to compare"}
      </Label>
      <div className="relative mt-3">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          id={inputId}
          disabled={full}
          placeholder="Search by name or brand"
          className="pl-10"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!full && matches.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line" aria-label={query ? "Matching products" : "Suggestions"}>
          {matches.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => add(o.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted-foreground">
                    {o.brandName} · {CATEGORY_INFO[o.category].label} · {formatSize(o.sizeValue, o.sizeUnit)}
                  </span>
                  <span className="block text-sm leading-snug font-medium text-ink">{o.name}</span>
                </span>
                {o.pricePaise && <span className="text-sm text-ink tabular-nums">{formatINR(o.pricePaise)}</span>}
                <PlusIcon className="size-4 text-sage-strong" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
