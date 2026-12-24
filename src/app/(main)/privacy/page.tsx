import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PRICE_MAX_AGE_DAYS } from "@/lib/pricing";
import { GUEST_RETENTION_DAYS, RATE_LIMIT_RETENTION_HOURS } from "@/server/maintenance";

export const metadata: Metadata = {
  title: "Privacy & how SkinBudget works",
  description: "What SkinBudget stores, how product and price data is sourced, and why it isn't medical advice.",
};

const LAST_UPDATED = "24 December 2026";

function Block({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-10 first-of-type:border-t-0 first-of-type:pt-0">
      <h2 className="font-display text-[1.75rem] leading-tight text-ink">{title}</h2>
      <div className="mt-4 grid gap-4 text-base leading-relaxed text-muted-foreground [&_strong]:font-medium [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="grid list-disc gap-2 pl-5 marker:text-sage">{children}</ul>;
}

export default function PrivacyPage() {
  return (
    <div className="page-container max-w-3xl pb-10">
      <PageHeader
        eyebrow="Privacy & transparency"
        title="Your data, our data, and what we don't do"
        description={<>Plain-language answers to what SkinBudget keeps and why. Last updated {LAST_UPDATED}.</>}
      />

      <nav aria-label="On this page" className="mb-10 flex flex-wrap gap-2 text-sm">
        {[
          ["#what-we-store", "What we store"],
          ["#guests", "Guests"],
          ["#your-controls", "Your controls"],
          ["#catalogue", "Product & price data"],
          ["#how-plans-work", "How suggestions are made"],
          ["#not-medical", "Not medical advice"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="rounded-full border border-line bg-surface px-4 py-2 text-ink transition-colors hover:border-line-strong hover:bg-muted"
          >
            {label}
          </a>
        ))}
      </nav>

      <Block id="what-we-store" title="What we store">
        <p>Only what&apos;s needed to plan a routine for you:</p>
        <List>
          <li>
            <strong>Your answers:</strong> monthly budget, skin type, concerns, ingredients you react to, want to avoid or
            prefer, and product preferences.
          </li>
          <li>
            <strong>Products you own</strong>, and if you tell us: roughly how much is left, when you bought or opened
            it, and how long a pack lasts you. This is only used to plan replacements.
          </li>
          <li>
            <strong>Products you add yourself</strong> (ones not in our catalogue): the name, brand, size and the price you
            paid, if you give it. Only you can see them. They&apos;re never added to the public catalogue, and removing one
            deletes it.
          </li>
          <li>
            <strong>Your plans.</strong> Each time your answers, budget or products change, the new plan is saved with the
            products it suggested and the reasons, so a plan you saw is never rewritten afterwards.
          </li>
          <li>
            <strong>Account details</strong>, if you create an account: your name, email address and a securely hashed
            password, or, if you sign in with Google, your Google account identifier and the sign-in tokens Google issues.
          </li>
          <li>
            <strong>Sign-in sessions:</strong> a session cookie keeps you signed in. Sessions record the IP address and
            browser for security, and expire after 30 days of inactivity.
          </li>
        </List>
        <p>
          To stop automated abuse, we count how often sign-in, sign-up, guest set-up, plan changes and data downloads are
          used. Each counter holds an IP address or an account identifier and a number, and is deleted after{" "}
          {RATE_LIMIT_RETENTION_HOURS} hours.
        </p>
        <p>
          We don&apos;t use advertising or analytics trackers, we don&apos;t sell or share your data, and we don&apos;t
          earn money from the products shown. There are no affiliate links.
        </p>
      </Block>

      <Block id="guests" title="Using SkinBudget as a guest">
        <p>
          You can set up a profile, get a plan and add your products without an account. When you first save, we create an
          anonymous guest record linked to a cookie in your browser. No email or name is needed.
        </p>
        <p>
          If you later create an account or sign in, your guest profile, products and plans move into that account and the
          guest record is deleted. Guest data with no visits for <strong>{GUEST_RETENTION_DAYS} days</strong> is deleted
          by a daily clean-up. Clearing your cookies also disconnects you from it.
        </p>
      </Block>

      <Block id="your-controls" title="Your controls">
        <List>
          <li>
            <strong>Edit</strong> your answers at any time from{" "}
            <Link href="/profile" className="text-sage-strong underline underline-offset-4">
              your profile
            </Link>
            , and update or remove products in{" "}
            <Link href="/inventory" className="text-sage-strong underline underline-offset-4">
              My products
            </Link>
            .
          </li>
          <li>
            <strong>Download</strong> everything we store about you, including your products and plans, as a JSON file from{" "}
            <Link href="/account" className="text-sage-strong underline underline-offset-4">
              Account &amp; data
            </Link>
            .
          </li>
          <li>
            <strong>Delete</strong> your account or guest data from the same page. Deletion is immediate and permanent.
          </li>
        </List>
      </Block>

      <Block id="catalogue" title="Where product and price data comes from">
        <p>
          Every product in the catalogue is a real product, recorded from the brand&apos;s own website and reviewed before it&apos;s added. Each
          product links to the page it came from, along with the date it was checked.
        </p>
        <List>
          <li>
            <strong>Ingredients:</strong> where we only have the brand&apos;s highlighted key ingredients rather than the
            full list, the product page says so. A product not listing an ingredient you avoid doesn&apos;t mean it&apos;s
            absent. Always check the full list on the pack.
          </li>
          <li>
            <strong>Prices</strong> are the brand&apos;s listed price on the day we checked. We keep a history of every
            price we&apos;ve recorded, and label a price as possibly outdated once it&apos;s more than {PRICE_MAX_AGE_DAYS}{" "}
            days old. Retailer prices, offers and availability change often, so the price you pay may differ.
          </li>
          <li>
            <strong>Claims</strong> such as skin type suitability, SPF or &ldquo;non-comedogenic&rdquo; are what the brand
            states. SkinBudget hasn&apos;t tested them.
          </li>
          <li>
            Products with similar ingredients or a lower price aren&apos;t necessarily equivalent. Formulation,
            concentration and texture all matter.
          </li>
        </List>
        <p>
          SkinBudget isn&apos;t affiliated with any brand. Product names and trademarks belong to their owners.
        </p>
      </Block>

      <Block id="how-plans-work" title="How suggestions are made">
        <p>
          Plans come from a fixed set of rules applied to your answers and the catalogue. No AI chooses products, and the
          same answers and prices always give the same plan.
        </p>
        <List>
          <li>
            <strong>Exclusions come first.</strong> A product containing an ingredient you react to or want to avoid is never
            suggested for purchase. Where we only know a product&apos;s key ingredients, we can&apos;t rule an ingredient
            out, so the plan shows a caution. Check the pack.
          </li>
          <li>
            <strong>Fit scores</strong> (out of 100) show how closely a product matches your answers and the brand&apos;s
            own description: skin type 30%, concerns 25%, ingredients 20%, price 15% and your product preferences 10%.
            They aren&apos;t clinical ratings, and don&apos;t measure how well a product works.
          </li>
          <li>
            <strong>Your budget</strong> is applied to the whole routine at once. A strict budget is never exceeded. A
            flexible one may go over by the amount you chose, and the plan always says when it does.
          </li>
        </List>
      </Block>

      <Block id="not-medical" title="Not medical advice">
        <p>
          SkinBudget helps you organise a basic skincare routine around a budget. It doesn&apos;t diagnose, treat or cure
          any skin condition, and its suggestions are general, based on the answers you give and the information brands
          publish.
        </p>
        <p>
          If you have a skin condition, a severe or persistent reaction, are pregnant or breastfeeding, or are using
          prescription treatments, <strong>please speak to a dermatologist or doctor</strong> before starting new
          products. Patch-test new products, and stop using anything that causes irritation.
        </p>
      </Block>
    </div>
  );
}
