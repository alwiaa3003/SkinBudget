import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ArrowRightIcon, PencilIcon, UserRoundPlusIcon } from "lucide-react";
import { BudgetIndicator } from "@/components/shared/budget-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { catalogueFiltersToQuery } from "@/lib/validation/catalogue";
import {
  CONCERN_INFO,
  INGREDIENT_FAMILIES,
  PRODUCT_PREFERENCES,
  SKIN_TYPE_INFO,
  type IngredientFamily,
  type ProductPreference,
} from "@/lib/vocabulary";
import { getProfileAndBudget } from "@/server/profile";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "My profile" };

function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-line bg-surface p-6 sm:p-7 ${className ?? ""}`}>
      <h2 className="eyebrow">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ChipList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item}>
          <Badge variant="outline" className="px-3 py-1 text-sm font-normal">
            {item}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

const families = (values: string[]) => values.map((v) => INGREDIENT_FAMILIES[v as IngredientFamily]?.label ?? v);

async function ProfileContent() {
  const viewer = await getViewer();
  const { profile, budget } = viewer ? await getProfileAndBudget(db, viewer.id) : { profile: null, budget: null };

  if (!profile || !budget) {
    return (
      <>
        <PageHeader eyebrow="Your profile" title="Let's get you set up" />
        <EmptyState
          icon={<UserRoundPlusIcon />}
          title="No profile yet"
          description="Answer a few quick questions about your budget and skin. It takes about two minutes, and you don't need an account."
          action={
            <>
              <Button asChild size="lg">
                <Link href="/onboarding">
                  Set up my profile <ArrowRightIcon />
                </Link>
              </Button>
              {!viewer && (
                <Button asChild size="lg" variant="outline">
                  <Link href="/sign-in">I have an account</Link>
                </Button>
              )}
            </>
          }
        />
      </>
    );
  }

  const exploreQuery = catalogueFiltersToQuery({
    skinType: profile.skinType === "UNSURE" ? null : profile.skinType,
    concern: profile.concerns[0] ?? null,
  });

  return (
    <>
      <PageHeader
        eyebrow="Your profile"
        title="Your skin profile"
        description={<>Last updated {formatDate(profile.updatedAt)}.</>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/onboarding">
                <PencilIcon /> Edit profile
              </Link>
            </Button>
            <Button asChild>
              <Link href="/plan">
                View my plan <ArrowRightIcon />
              </Link>
            </Button>
          </>
        }
      />

      {viewer?.isGuest && (
        <div className="mb-6 flex flex-col gap-4 rounded-3xl bg-sage-wash p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-ink">You&apos;re using SkinBudget as a guest</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Your profile, products and plan are saved in this browser only. Create a free account to keep them.
              Everything moves across automatically.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button asChild>
              <Link href="/sign-up">Create account</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Monthly budget" className="lg:col-span-2">
          <BudgetIndicator monthlyBudgetPaise={budget.monthlyBudgetPaise} mode={budget.mode} flexPercent={budget.flexPercent} />
        </Panel>

        <Panel title="Skin">
          <p className="font-display text-3xl text-ink">{SKIN_TYPE_INFO[profile.skinType].label}</p>
          <p className="mt-1 text-sm text-muted-foreground">{SKIN_TYPE_INFO[profile.skinType].description}</p>
          <h3 className="mt-6 text-sm font-medium text-ink">Focus concerns</h3>
          <div className="mt-2">
            <ChipList items={profile.concerns.map((c) => CONCERN_INFO[c].label)} empty="None, just the basics." />
          </div>
        </Panel>

        <Panel title="Ingredients">
          <dl className="grid gap-5">
            <div>
              <dt className="text-sm font-medium text-ink">Reacted to</dt>
              <dd className="mt-2">
                <ChipList items={families(profile.sensitivities)} empty="Nothing listed." />
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-ink">Rather avoid</dt>
              <dd className="mt-2">
                <ChipList items={families(profile.excludedIngredients)} empty="Nothing listed." />
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-ink">Would like</dt>
              <dd className="mt-2">
                <ChipList items={families(profile.preferredIngredients)} empty="No preference." />
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Product preferences" className="lg:col-span-2">
          <ChipList
            items={profile.productPreferences.map((p) => PRODUCT_PREFERENCES[p as ProductPreference]?.label ?? p)}
            empty="No particular preferences."
          />
        </Panel>
      </div>

      <section className="mt-10 flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <h2 className="font-display text-2xl text-ink">Browse products for your skin</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            See products whose brands say they suit {SKIN_TYPE_INFO[profile.skinType].label.toLowerCase()} skin
            {profile.concerns[0] ? ` and target ${CONCERN_INFO[profile.concerns[0]].label.toLowerCase()}` : ""}.
          </p>
        </div>
        <Button asChild>
          <Link href={`/explore${exploreQuery}`}>
            Explore matches <ArrowRightIcon />
          </Link>
        </Button>
      </section>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <div aria-label="Loading profile" role="status">
      <div className="pt-14 pb-8">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="mt-4 h-11 w-72 rounded-xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-44 rounded-3xl lg:col-span-2" />
        <Skeleton className="h-56 rounded-3xl" />
        <Skeleton className="h-56 rounded-3xl" />
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="page-container">
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}
