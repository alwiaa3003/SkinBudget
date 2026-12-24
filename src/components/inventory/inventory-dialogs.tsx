"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, Loader2Icon, PackagePlusIcon, PencilIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  addCustomProductAction,
  addOwnedProductAction,
  removeOwnedProductAction,
  updateOwnedProductAction,
} from "@/app/(main)/inventory/actions";
import { ChipGroup, SelectionChip } from "@/components/shared/selection";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine/config";
import { estimatePackDays } from "@/lib/engine/costs";
import { formatINR, formatSize } from "@/lib/format";
import { CATEGORIES, CATEGORY_INFO, type CategoryValue } from "@/lib/vocabulary";
import { EMPTY_USAGE, usageInput, UsageFields, type UsageDraft } from "./usage-fields";

export interface PickerOption {
  id: string;
  name: string;
  brandName: string;
  category: CategoryValue;
  sizeValue: number;
  sizeUnit: "ML" | "G";
  pricePaise: number | null;
}

const estimate = (category: CategoryValue, sizeValue: number) =>
  sizeValue > 0 ? estimatePackDays({ category, sizeValue }, DEFAULT_ENGINE_CONFIG).days : null;

const dialogClass = "max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto rounded-3xl p-6 sm:max-w-xl sm:p-7";

// ─── Add ─────────────────────────────────────────────────────

function CatalogueTab({ options, ownedIds, initialCategory, today, onDone }: {
  options: PickerOption[];
  ownedIds: string[];
  initialCategory: CategoryValue | null;
  today: string;
  onDone: () => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryValue | null>(initialCategory);
  const [selected, setSelected] = useState<PickerOption | null>(null);
  const [usage, setUsage] = useState<UsageDraft>(EMPTY_USAGE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter(
      (o) => (!category || o.category === category) && (!q || `${o.brandName} ${o.name}`.toLowerCase().includes(q)),
    );
  }, [options, query, category]);

  const add = () => {
    if (!selected) return;
    startTransition(async () => {
      const result = await addOwnedProductAction({ productId: selected.id, ...usageInput(usage) });
      if (result.ok) {
        toast.success(result.data?.status === "already-owned" ? "That's already in your products." : `Added ${selected.name}. Your plan has been updated.`);
        onDone();
      } else {
        setErrors(result.errors ?? {});
        toast.error(result.message);
      }
    });
  };

  if (selected) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-canvas p-4">
          <p className="text-xs text-muted-foreground">{selected.brandName} · {CATEGORY_INFO[selected.category].label}</p>
          <p className="mt-0.5 text-sm font-medium text-ink">{selected.name}</p>
          <button type="button" className="mt-2 text-sm font-medium text-sage-strong underline-offset-4 hover:underline" onClick={() => setSelected(null)}>
            Choose a different product
          </button>
        </div>
        <UsageFields draft={usage} onChange={setUsage} errors={errors} estimateDays={estimate(selected.category, selected.sizeValue)} today={today} />
        <Button className="w-full sm:w-auto" onClick={add} disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" /> : <PackagePlusIcon />} Add to my products
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Label htmlFor={searchId} className="sr-only">
          Search the catalogue
        </Label>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input id={searchId} placeholder="Search by name or brand" className="pl-10" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ChipGroup label="Filter by category">
        {CATEGORIES.map((c) => (
          <SelectionChip key={c} selected={category === c} onToggle={() => setCategory(category === c ? null : c)}>
            {CATEGORY_INFO[c].plural}
          </SelectionChip>
        ))}
      </ChipGroup>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-2xl border border-line" aria-label="Matching products">
        {matches.length === 0 && <li className="p-4 text-sm text-muted-foreground">No matches. Try the “Not listed” tab to add it yourself.</li>}
        {matches.map((o) => {
          const owned = ownedIds.includes(o.id);
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={owned}
                onClick={() => setSelected(o)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted-foreground">{o.brandName} · {CATEGORY_INFO[o.category].label}</span>
                  <span className="block text-sm leading-snug font-medium text-ink">{o.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatSize(o.sizeValue, o.sizeUnit)}
                    {o.pricePaise ? ` · ${formatINR(o.pricePaise)}` : ""}
                  </span>
                </span>
                {owned ? (
                  <span className="flex items-center gap-1 text-xs text-sage-deep">
                    <CheckIcon className="size-3.5" aria-hidden="true" /> Owned
                  </span>
                ) : (
                  <span className="text-sm font-medium text-sage-strong">Select</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface CustomDraft {
  name: string;
  brandName: string;
  category: CategoryValue | null;
  sizeValue: string;
  sizeUnit: "ML" | "G";
  pricePaidRupees: string;
}

function CustomTab({ initialCategory, today, onDone }: { initialCategory: CategoryValue | null; today: string; onDone: () => void }) {
  const ids = { name: useId(), brand: useId(), size: useId(), price: useId() };
  const [draft, setDraft] = useState<CustomDraft>({ name: "", brandName: "", category: initialCategory, sizeValue: "", sizeUnit: "ML", pricePaidRupees: "" });
  const [usage, setUsage] = useState<UsageDraft>(EMPTY_USAGE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const digits = (v: string, max: number) => v.replace(/[^0-9]/g, "").slice(0, max);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await addCustomProductAction({
        name: draft.name,
        brandName: draft.brandName,
        category: draft.category ?? undefined,
        sizeValue: draft.sizeValue ? Number(draft.sizeValue) : undefined,
        sizeUnit: draft.sizeUnit,
        pricePaidRupees: draft.pricePaidRupees ? Number(draft.pricePaidRupees) : null,
        ...usageInput(usage),
      });
      if (result.ok) {
        toast.success(`Added ${draft.name.trim()}. Your plan has been updated.`);
        onDone();
      } else {
        setErrors(result.errors ?? {});
        toast.error(result.message);
      }
    });
  };

  const error = (key: string) => errors[key] && <p className="mt-2 text-sm text-danger">{errors[key]}</p>;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <p className="text-sm leading-relaxed text-muted-foreground">
        For products we don&apos;t list. They stay private to you. We can&apos;t check their ingredients, so they&apos;re never
        checked against the ingredients you avoid.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.name} className="text-sm text-ink">Product name</Label>
          <Input id={ids.name} className="mt-2" value={draft.name} aria-invalid={Boolean(errors.name)} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          {error("name")}
        </div>
        <div>
          <Label htmlFor={ids.brand} className="text-sm text-ink">Brand</Label>
          <Input id={ids.brand} className="mt-2" value={draft.brandName} aria-invalid={Boolean(errors.brandName)} onChange={(e) => setDraft({ ...draft, brandName: e.target.value })} />
          {error("brandName")}
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-ink">Category</p>
        <ChipGroup label="Category" className="mt-2">
          {CATEGORIES.map((c) => (
            <SelectionChip key={c} selected={draft.category === c} onToggle={() => setDraft({ ...draft, category: c })}>
              {CATEGORY_INFO[c].label}
            </SelectionChip>
          ))}
        </ChipGroup>
        {error("category")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={ids.size} className="text-sm text-ink">Pack size</Label>
          <div className="mt-2 flex gap-2">
            <Input id={ids.size} inputMode="numeric" pattern="[0-9]*" className="tabular-nums" value={draft.sizeValue} aria-invalid={Boolean(errors.sizeValue)} onChange={(e) => setDraft({ ...draft, sizeValue: digits(e.target.value, 4) })} />
            <div className="flex shrink-0 rounded-full border border-line-strong p-1" role="group" aria-label="Unit">
              {(["ML", "G"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={draft.sizeUnit === u}
                  onClick={() => setDraft({ ...draft, sizeUnit: u })}
                  className={cn("rounded-full px-3 text-sm font-medium", draft.sizeUnit === u ? "bg-sage-soft text-sage-deep" : "text-ink-muted")}
                >
                  {u === "ML" ? "ml" : "g"}
                </button>
              ))}
            </div>
          </div>
          {error("sizeValue")}
        </div>
        <div>
          <Label htmlFor={ids.price} className="text-sm text-ink">
            Price you paid <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <div className="relative mt-2">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground">₹</span>
            <Input id={ids.price} inputMode="numeric" pattern="[0-9]*" className="pl-8 tabular-nums" value={draft.pricePaidRupees} aria-invalid={Boolean(errors.pricePaidRupees)} onChange={(e) => setDraft({ ...draft, pricePaidRupees: digits(e.target.value, 5) })} />
          </div>
          {error("pricePaidRupees")}
        </div>
      </div>
      <UsageFields
        draft={usage}
        onChange={setUsage}
        errors={errors}
        estimateDays={draft.category && draft.sizeValue ? estimate(draft.category, Number(draft.sizeValue)) : null}
        today={today}
      />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? <Loader2Icon className="animate-spin" /> : <PackagePlusIcon />} Add to my products
      </Button>
    </form>
  );
}

export function AddProductDialog({
  options,
  ownedIds,
  initialCategory,
  defaultOpen,
  today,
  triggerLabel = "Add a product",
  triggerVariant = "default",
}: {
  options: PickerOption[];
  ownedIds: string[];
  initialCategory: CategoryValue | null;
  defaultOpen: boolean;
  today: string;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<"catalogue" | "custom">("catalogue");
  const tabIds = useId();
  const close = () => {
    setOpen(false);
    router.replace("/inventory", { scroll: false });
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else setOpen(true);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={triggerVariant}>
          <PackagePlusIcon /> {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className={dialogClass}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal text-ink">Add a product you own</DialogTitle>
          <DialogDescription>We&apos;ll use it in your routine instead of suggesting you buy another.</DialogDescription>
        </DialogHeader>
        <div className="flex rounded-full bg-muted p-1" role="tablist" aria-label="Where to find it">
          {(["catalogue", "custom"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`${tabIds}-${t}-tab`}
              aria-controls={`${tabIds}-panel`}
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("flex-1 rounded-full px-4 py-2 text-sm font-medium transition-colors", tab === t ? "bg-surface text-ink shadow-soft" : "text-ink-muted hover:text-ink")}
            >
              {t === "catalogue" ? "From our catalogue" : "Not listed"}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${tabIds}-panel`} aria-labelledby={`${tabIds}-${tab}-tab`}>
          {tab === "catalogue" ? (
            <CatalogueTab options={options} ownedIds={ownedIds} initialCategory={initialCategory} today={today} onDone={close} />
          ) : (
            <CustomTab initialCategory={initialCategory} today={today} onDone={close} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit and remove ─────────────────────────────────────────

export function EditUsageDialog({
  item,
  today,
}: {
  item: { id: string; name: string; percentRemaining: number | null; purchaseDate: string | null; estimatedUsageDays: number | null; estimateDays: number };
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const initial: UsageDraft = {
    percentRemaining: item.percentRemaining,
    purchaseDate: item.purchaseDate ?? "",
    estimatedUsageDays: item.estimatedUsageDays ? String(item.estimatedUsageDays) : "",
  };
  const [usage, setUsage] = useState<UsageDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await updateOwnedProductAction(item.id, usageInput(usage));
      if (result.ok) {
        toast.success("Saved. Your plan has been updated.");
        setOpen(false);
      } else {
        setErrors(result.errors ?? {});
        toast.error(result.message);
      }
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setUsage(initial);
          setErrors({});
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Update ${item.name}`}>
          <PencilIcon /> Update
        </Button>
      </DialogTrigger>
      <DialogContent className={dialogClass}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal text-ink">Update usage</DialogTitle>
          <DialogDescription>{item.name}</DialogDescription>
        </DialogHeader>
        <UsageFields draft={usage} onChange={setUsage} errors={errors} estimateDays={item.estimateDays} today={today} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2Icon className="animate-spin" />} Save
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveItemButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const remove = () =>
    startTransition(async () => {
      const result = await removeOwnedProductAction(id);
      if (result.ok) {
        toast.success(`Removed ${name}.`);
        setOpen(false);
      } else {
        toast.error(result.message);
      }
    });
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Remove ${name}`}>
          <Trash2Icon /> Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[calc(100%-2.5rem)] gap-5 rounded-3xl p-6 data-[size=default]:max-w-[calc(100%-2.5rem)] data-[size=default]:sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl font-normal">Remove this product?</AlertDialogTitle>
          <AlertDialogDescription>
            {name} will be removed from your products, and your plan will be updated. If you added it yourself, its details are deleted too.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Keep it</AlertDialogCancel>
          <Button variant="destructive" onClick={remove} disabled={pending}>
            {pending && <Loader2Icon className="animate-spin" />} Remove
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** One-tap "I own this" for product pages. */
export function OwnThisButton({ productId, productName, owned }: { productId: string; productName: string; owned: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [isOwned, setOwned] = useState(owned);
  if (isOwned) {
    return (
      <Button variant="secondary" onClick={() => router.push("/inventory")}>
        <CheckIcon /> In your products
      </Button>
    );
  }
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await addOwnedProductAction({ productId });
          if (result.ok) {
            setOwned(true);
            toast.success(`Added ${productName} to your products.`, { action: { label: "View", onClick: () => router.push("/inventory") } });
          } else {
            toast.error(result.message);
          }
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <PackagePlusIcon />} I own this
    </Button>
  );
}
