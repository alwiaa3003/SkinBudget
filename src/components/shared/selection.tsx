"use client";

import type { ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "cn";

/** A toggleable chip for multi-select lists (aria-pressed toggle button). */
export function SelectionChip({
  selected,
  onToggle,
  disabled,
  children,
  hint,
}: {
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      title={hint || undefined}
      onClick={onToggle}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150",
        "focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        selected
          ? "border-sage-strong bg-sage-soft text-sage-deep"
          : "border-line-strong bg-surface text-ink hover:border-ink/40",
        disabled && !selected && "cursor-not-allowed opacity-45 hover:border-line-strong",
      )}
    >
      {selected && <CheckIcon className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ChipGroup({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {children}
    </div>
  );
}

/** Single-choice cards built on Radix RadioGroup (arrow-key navigation, proper radio semantics). */
export function SelectionCardGroup({
  value,
  onValueChange,
  label,
  children,
  className,
}: {
  value: string | undefined;
  onValueChange: (value: string) => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <RadioGroupPrimitive.Root
      value={value ?? ""}
      onValueChange={onValueChange}
      aria-label={label}
      className={cn("grid gap-3", className)}
    >
      {children}
    </RadioGroupPrimitive.Root>
  );
}

export function SelectionCard({
  value,
  title,
  description,
  icon,
}: {
  value: string;
  title: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <RadioGroupPrimitive.Item
      value={value}
      className={cn(
        "group relative flex w-full items-start gap-3 rounded-2xl border bg-surface p-4 text-left transition-[border-color,box-shadow,background-color] duration-150",
        "border-line hover:border-line-strong",
        "focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        "data-[state=checked]:border-sage-strong data-[state=checked]:bg-sage-wash data-[state=checked]:shadow-[inset_0_0_0_1px_var(--sb-sage-strong)]",
      )}
    >
      {icon && (
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-ink-muted group-data-[state=checked]:bg-sage-soft group-data-[state=checked]:text-sage-deep [&_svg]:size-4">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[0.95rem] font-medium text-ink">{title}</span>
        {description && <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{description}</span>}
      </span>
      <span
        aria-hidden="true"
        className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface group-data-[state=checked]:border-sage-strong group-data-[state=checked]:bg-sage-strong"
      >
        <CheckIcon className="size-3 text-white opacity-0 group-data-[state=checked]:opacity-100" />
      </span>
    </RadioGroupPrimitive.Item>
  );
}
