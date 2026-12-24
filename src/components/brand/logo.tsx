import Link from "next/link";
import { cn } from "cn";

/** The SkinBudget mark: a simple droplet resting in a coin-like circle. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <circle cx="16" cy="16" r="15" fill="var(--sb-sage-soft)" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="var(--sb-sage)" strokeWidth="1.25" />
      <path
        d="M16 7.5c3.6 4.4 6 7.7 6 10.7a6 6 0 1 1-12 0c0-3 2.4-6.3 6-10.7Z"
        fill="var(--sb-sage-strong)"
      />
      <path d="M13.2 18.6a3 3 0 0 0 2.6 2.9" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("inline-flex items-center gap-2 rounded-full text-ink", className)}
      aria-label="SkinBudget home"
    >
      <LogoMark />
      <span className="font-display text-[1.35rem] leading-none tracking-tight">SkinBudget</span>
    </Link>
  );
}
