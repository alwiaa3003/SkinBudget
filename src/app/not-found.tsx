import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { NotFoundContent } from "@/components/shared/not-found-content";

export const metadata: Metadata = { title: "Page not found" };

/** Unmatched URLs. This sits above the (main) layout, so it renders the header and footer itself. */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="page-container flex-1">
        <NotFoundContent />
      </main>
      <SiteFooter />
    </div>
  );
}
