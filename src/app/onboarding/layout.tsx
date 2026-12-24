import Link from "next/link";
import { XIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

/** A focused layout for the guided flow: no main navigation, just a way out. */
export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <>
      <header className="border-b border-line bg-canvas">
        <div className="page-container flex h-16 items-center justify-between">
          <Logo />
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <XIcon /> Exit
            </Link>
          </Button>
        </div>
      </header>
      <main id="main" className="page-container flex-1 pt-8 pb-16 sm:pt-12">
        {children}
      </main>
    </>
  );
}
