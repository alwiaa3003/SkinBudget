"use client";

import Link from "next/link";
import { RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Fallback UI for route error boundaries. Shows a reference id, never the raw error message. */
export function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-center py-20 text-center sm:py-28">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-3 font-display text-[2.25rem] leading-tight text-ink">We couldn&apos;t load this page</h1>
      <p className="mt-3 text-base leading-relaxed text-muted-foreground">
        This is usually temporary. Try again, and if it keeps happening, come back in a few minutes. Anything you&apos;ve
        already saved is safe.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" onClick={() => retry()}>
          <RotateCcwIcon /> Try again
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/">Go to the home page</Link>
        </Button>
      </div>
      {digest && <p className="mt-8 text-xs text-muted-foreground">Reference: {digest}</p>}
    </div>
  );
}
