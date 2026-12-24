import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-surface">
      <div className="page-container grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            A budget-first skincare planner for India. SkinBudget helps you plan purchases. It is not medical
            advice and doesn&apos;t diagnose or treat skin conditions.
          </p>
        </div>
        <nav aria-label="Footer" className="text-sm">
          <p className="eyebrow mb-3">SkinBudget</p>
          <ul className="grid gap-2">
            <li>
              <Link className="text-ink hover:underline" href="/onboarding">
                Set up your profile
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/plan">
                My plan
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/budget">
                Budget planner
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/explore">
                Explore products
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/compare">
                Compare products
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/#how-it-works">
                How it works
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Legal" className="text-sm">
          <p className="eyebrow mb-3">Trust</p>
          <ul className="grid gap-2">
            <li>
              <Link className="text-ink hover:underline" href="/privacy">
                Privacy &amp; your data
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/privacy#catalogue">
                How we source product data
              </Link>
            </li>
            <li>
              <Link className="text-ink hover:underline" href="/privacy#not-medical">
                Not medical advice
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <p className="page-container py-5 text-xs leading-relaxed text-muted-foreground">
          Prices are recorded from the cited source on the date shown and can change at any time. Brand claims are shown as
          stated by the brand; SkinBudget has not tested them. All prices in Indian rupees (₹).
        </p>
      </div>
    </footer>
  );
}
