"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDownIcon, ColumnsIcon, LogOutIcon, MenuIcon, ShieldCheckIcon, UserRoundIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/brand/logo";
import { authClient } from "@/lib/auth-client";
import type { Viewer } from "@/server/session";
import { NAV_ITEMS, SECONDARY_NAV_ITEMS, isActive } from "./nav-items";

function useSignOut() {
  const router = useRouter();
  return async () => {
    const { error } = await authClient.signOut();
    if (error) {
      toast.error("Couldn't sign you out. Please try again.");
      return;
    }
    toast.success("Signed out");
    router.push("/");
    router.refresh();
  };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function AccountMenuLinks() {
  return (
    <>
      <DropdownMenuItem asChild>
        <Link href="/profile">
          <UserRoundIcon /> My profile
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/compare">
          <ColumnsIcon /> Compare products
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/account">
          <ShieldCheckIcon /> Account &amp; data
        </Link>
      </DropdownMenuItem>
    </>
  );
}

export function AccountControls({ viewer }: { viewer: Viewer | null }) {
  const signOut = useSignOut();

  return (
    <div className="flex items-center gap-2">
      <div className="hidden items-center gap-2 lg:flex">
        {!viewer && (
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/onboarding">Get started</Link>
            </Button>
          </>
        )}

        {viewer?.isGuest && (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Guest menu"
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-xs font-medium text-ink-muted transition-colors hover:bg-line hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                >
                  Guest <ChevronDownIcon className="size-3.5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <span className="block text-sm font-medium text-ink">Using SkinBudget as a guest</span>
                  <span className="block text-xs text-muted-foreground">Create an account to keep your plan.</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <AccountMenuLinks />
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild size="sm" variant="secondary">
              <Link href="/sign-up">Save my plan</Link>
            </Button>
          </>
        )}

        {viewer && !viewer.isGuest && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-full bg-sage-soft text-sm font-semibold text-sage-deep transition-colors hover:bg-[#e3e8dd] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                aria-label="Account menu"
              >
                {initials(viewer.name) || <UserRoundIcon className="size-4" />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <span className="block truncate text-sm font-medium text-ink">{viewer.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{viewer.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <AccountMenuLinks />
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOutIcon /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <MobileNav viewer={viewer} onSignOut={signOut} />
    </div>
  );
}

function MobileNav({ viewer, onSignOut }: { viewer: Viewer | null; onSignOut: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const linkClass = (active: boolean) =>
    cn(
      "flex min-h-12 items-center rounded-xl px-4 text-base font-medium transition-colors",
      active ? "bg-sage-soft text-sage-deep" : "text-ink hover:bg-muted",
    );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <MenuIcon className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[88vw] max-w-sm gap-0 bg-canvas p-0">
        <SheetHeader className="border-b border-line px-5 py-4">
          <SheetTitle asChild>
            <div onClick={() => setOpen(false)}>
              <Logo />
            </div>
          </SheetTitle>
          <SheetDescription className="sr-only">Site navigation</SheetDescription>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-col gap-1 p-3">
          {NAV_ITEMS.map((item) => (
            <SheetClose asChild key={item.href}>
              <Link href={item.href} className={linkClass(isActive(pathname, item.href))}>
                {item.label}
              </Link>
            </SheetClose>
          ))}
          <div className="my-2 border-t border-line" role="presentation" />
          {SECONDARY_NAV_ITEMS.map((item) => (
            <SheetClose asChild key={item.href}>
              <Link href={item.href} className={cn(linkClass(isActive(pathname, item.href)), "min-h-11 text-[0.95rem] text-ink-muted")}>
                {item.label}
              </Link>
            </SheetClose>
          ))}
        </nav>
        <div className="mt-auto border-t border-line p-4">
          {!viewer && (
            <div className="grid gap-2">
              <SheetClose asChild>
                <Button asChild size="lg">
                  <Link href="/onboarding">Get started</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild size="lg" variant="outline">
                  <Link href="/sign-in">Sign in</Link>
                </Button>
              </SheetClose>
            </div>
          )}
          {viewer?.isGuest && (
            <div className="grid gap-2">
              <p className="px-1 pb-1 text-sm text-muted-foreground">
                You&apos;re using SkinBudget as a guest. Create an account to keep your plan and products.
              </p>
              <SheetClose asChild>
                <Button asChild size="lg">
                  <Link href="/sign-up">Save my plan</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild size="lg" variant="ghost">
                  <Link href="/account">Guest data</Link>
                </Button>
              </SheetClose>
            </div>
          )}
          {viewer && !viewer.isGuest && (
            <div className="grid gap-2">
              <p className="truncate px-1 pb-1 text-sm text-muted-foreground">Signed in as {viewer.email}</p>
              <SheetClose asChild>
                <Button asChild size="lg" variant="outline">
                  <Link href="/account">Account &amp; data</Link>
                </Button>
              </SheetClose>
              <Button
                size="lg"
                variant="ghost"
                onClick={async () => {
                  setOpen(false);
                  await onSignOut();
                }}
              >
                Sign out
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
