import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { getViewer } from "@/server/session";
import { AccountControls } from "./account-controls";
import { MainNav, MainNavLinks } from "./main-nav";

async function AccountArea() {
  const viewer = await getViewer();
  return <AccountControls viewer={viewer} />;
}

function AccountAreaFallback() {
  return <div className="h-10 w-10 rounded-full bg-muted lg:w-44" aria-hidden="true" />;
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="page-container flex h-16 items-center justify-between gap-6">
        <Logo />
        <Suspense fallback={<MainNavLinks pathname={null} />}>
          <MainNav />
        </Suspense>
        <Suspense fallback={<AccountAreaFallback />}>
          <AccountArea />
        </Suspense>
      </div>
    </header>
  );
}
