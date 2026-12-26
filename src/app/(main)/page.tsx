import Link from "next/link";
import {
  ArrowRightIcon,
  BadgeIndianRupeeIcon,
  LayersIcon,
  ListChecksIcon,
  ReceiptTextIcon,
  ScaleIcon,
  SearchCheckIcon,
} from "lucide-react";
import { HeroVisual } from "@/components/landing/hero-visual";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { getCatalogueStats } from "@/server/catalogue";

const steps = [
  {
    title: "Set a monthly budget",
    body: "Pick an amount and decide whether it's a hard limit or can stretch a little. Any overspend is always shown.",
  },
  {
    title: "Describe your skin",
    body: "Skin type, the concerns you care most about, and ingredients you'd rather avoid. A few taps, no quiz marathon.",
  },
  {
    title: "Add what you already own",
    body: "Products on your shelf count towards your routine, so you don't buy a second cleanser you don't need.",
  },
  {
    title: "Get a prioritised plan",
    body: "A complete routine plus a shopping list: what to buy first, what can wait and what you can skip.",
  },
];

const principles = [
  {
    icon: LayersIcon,
    title: "Essentials before extras",
    body: "Cleanser, moisturiser and sunscreen come first. A treatment is only suggested for a concern you chose, it is always marked optional, and you can skip it.",
  },
  {
    icon: ScaleIcon,
    title: "Suitability, not just price",
    body: "Products are scored on how well they match your skin and preferences, then fitted to your budget. The cheapest option doesn't win by default.",
  },
  {
    icon: ReceiptTextIcon,
    title: "Upfront cost vs monthly cost",
    body: "A ₹400 tube that lasts two months costs about ₹200 a month. You'll see both numbers, kept clearly apart.",
  },
  {
    icon: SearchCheckIcon,
    title: "Shows its working",
    body: "Every suggestion explains why it was picked or deferred, based on the actual scoring rather than marketing copy.",
  },
];

async function CatalogueFacts() {
  const stats = await getCatalogueStats();
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3">
      <div className="bg-surface p-6">
        <dt className="text-sm text-muted-foreground">Products in the catalogue</dt>
        <dd className="mt-1 font-display text-4xl text-ink">{stats.total}</dd>
      </div>
      <div className="bg-surface p-6">
        <dt className="text-sm text-muted-foreground">With a cited source</dt>
        <dd className="mt-1 font-display text-4xl text-ink">
          {stats.total > 0 ? `${Math.round((stats.withSource / stats.total) * 100)}%` : "–"}
        </dd>
      </div>
      <div className="col-span-2 bg-surface p-6 sm:col-span-1">
        <dt className="text-sm text-muted-foreground">Prices last checked</dt>
        <dd className="mt-1 font-display text-4xl text-ink">
          {stats.lastVerifiedAt ? formatDate(stats.lastVerifiedAt) : "Not yet"}
        </dd>
      </div>
    </dl>
  );
}

export default function LandingPage() {
  return (
    <>
      <section className="page-container grid items-center gap-16 pt-12 pb-24 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-20 lg:pt-20">
        <div>
          <p className="eyebrow">Skincare planning for India</p>
          <h1 className="mt-5 font-display text-[2.75rem] leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-[4.25rem]">
            A skincare routine that <em className="text-sage-strong italic">fits</em> your budget.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Tell SkinBudget what you can spend and what&apos;s already on your shelf. It plans a practical routine,
            puts the essentials first and shows exactly where your money goes.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/onboarding">
                Start with your budget <ArrowRightIcon />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/explore">Explore products</Link>
            </Button>
          </div>
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
            <BadgeIndianRupeeIcon className="size-4 text-sage-strong" aria-hidden="true" />
            Free. No account needed to get started.
          </p>
        </div>
        <HeroVisual />
      </section>

      <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-surface">
        <div className="page-container py-20 sm:py-24">
          <div className="max-w-2xl">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 font-display text-4xl leading-tight text-ink sm:text-[2.75rem]">
              Four short steps to a plan you can actually afford.
            </h2>
          </div>
          <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {steps.map((step, index) => (
              <li key={step.title} className="border-t border-line pt-6">
                <span className="font-display text-3xl text-sage-strong">0{index + 1}</span>
                <h3 className="mt-4 text-lg font-medium text-ink">{step.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="page-container py-20 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="eyebrow">Why SkinBudget</p>
            <h2 className="mt-3 font-display text-4xl leading-tight text-ink sm:text-[2.75rem]">
              Spend less by buying the <em className="italic">right</em> things, in the right order.
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
              Most overspending comes from duplicates and impulse extras. SkinBudget is built to avoid both.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {principles.map(({ icon: Icon, title, body }) => (
              <article key={title} className="rounded-3xl border border-line bg-surface p-6">
                <span className="flex size-10 items-center justify-center rounded-full bg-sage-soft text-sage-deep">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-medium text-ink">{title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="page-container pb-20 sm:pb-24">
        <div className="rounded-[2rem] bg-sage-wash p-6 sm:p-12">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <p className="eyebrow">Honest by design</p>
              <h2 className="mt-3 font-display text-3xl leading-tight text-ink sm:text-4xl">
                Real products, real prices, with the receipts.
              </h2>
              <ul className="mt-6 grid gap-3 text-[0.95rem] text-ink">
                {[
                  "Every price links to where it was checked, with the date.",
                  "Brand claims are labelled as the brand's, not ours.",
                  "Missing ingredient lists are marked as missing, never guessed.",
                  "No sponsored rankings and no medical claims.",
                ].map((line) => (
                  <li key={line} className="flex gap-3">
                    <ListChecksIcon className="mt-0.5 size-4 shrink-0 text-sage-strong" aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <CatalogueFacts />
          </div>
        </div>
      </section>

      <section className="page-container">
        <div className="flex flex-col items-start gap-6 rounded-[2rem] bg-ink px-6 py-12 text-canvas sm:px-12 sm:py-16 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl leading-tight sm:text-4xl">Start with what you can spend.</h2>
            <p className="mt-3 text-base leading-relaxed text-canvas/75">
              It takes about two minutes. Your answers stay private, and you can delete them at any time.
            </p>
          </div>
          <Button asChild size="lg" className="bg-canvas text-ink hover:bg-white">
            <Link href="/onboarding">
              Set up my profile <ArrowRightIcon />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
