"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { NAV_ITEMS, isActive } from "./nav-items";

export function MainNav() {
  const pathname = usePathname();
  return <MainNavLinks pathname={pathname} />;
}

/** Rendered without an active state while the pathname is unknown (static fallback). */
export function MainNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {NAV_ITEMS.map((item) => {
        const active = pathname ? isActive(pathname, item.href) : false;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-150",
              active ? "bg-sage-soft text-sage-deep" : "text-ink-muted hover:bg-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
