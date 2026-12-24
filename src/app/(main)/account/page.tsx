import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ArrowRightIcon, ShieldCheckIcon } from "lucide-react";
import { DeleteAccountDialog, DownloadDataButton, SignOutButton } from "@/components/account/account-actions";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getAccountOverview } from "@/server/account";
import { GUEST_RETENTION_DAYS } from "@/server/maintenance";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Account & data" };

const PROVIDER_LABELS: Record<string, string> = { credential: "Email and password", google: "Google" };

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-5 rounded-3xl border border-line bg-surface p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-8">
      <div>
        <h2 className="font-display text-2xl text-ink">{title}</h2>
        {description && <div className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{description}</div>}
      </div>
      <div className="flex flex-wrap gap-3 sm:justify-end">{children}</div>
    </section>
  );
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

async function AccountContent() {
  const viewer = await getViewer();
  const overview = viewer ? await getAccountOverview(db, viewer.id) : null;

  if (!viewer || !overview) {
    return (
      <>
        <PageHeader eyebrow="Account & data" title="You're not signed in" />
        <EmptyState
          icon={<ShieldCheckIcon />}
          title="Nothing stored yet"
          description="SkinBudget doesn't keep anything about you until you save a profile. Sign in to manage an existing account."
          action={
            <>
              <Button asChild size="lg">
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/onboarding">
                  Set up a profile <ArrowRightIcon />
                </Link>
              </Button>
            </>
          }
        />
      </>
    );
  }

  const { counts } = overview;
  const stored = [
    counts.profile && "a skin profile",
    counts.budget && "a monthly budget",
    counts.inventory > 0 && plural(counts.inventory, "owned product"),
    counts.submittedProducts > 0 && plural(counts.submittedProducts, "product you added"),
    counts.routines > 0 && plural(counts.routines, "saved plan"),
  ].filter(Boolean) as string[];
  const storedSentence =
    stored.length > 0
      ? `We currently hold ${new Intl.ListFormat("en-IN", { type: "conjunction" }).format(stored)}.`
      : "You haven't saved anything yet.";

  return (
    <>
      <PageHeader
        eyebrow="Account & data"
        title={viewer.isGuest ? "Your guest data" : "Your account"}
        description={
          viewer.isGuest ? (
            <>
              You&apos;re using SkinBudget without an account. Your data is linked to this browser only, and is deleted
              automatically after {GUEST_RETENTION_DAYS} days without a visit.
            </>
          ) : (
            <>Manage how you sign in and what we store.</>
          )
        }
      />

      <div className="grid gap-4">
        {viewer.isGuest ? (
          <Section
            title="Keep your profile"
            description="Create a free account to keep your profile across devices. Everything you've saved as a guest moves across."
          >
            <Button asChild>
              <Link href="/sign-up">Create account</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </Section>
        ) : (
          <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <h2 className="font-display text-2xl text-ink">Details</h2>
            <dl className="mt-5 grid gap-5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Name</dt>
                <dd className="mt-1 font-medium break-words text-ink">{viewer.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="mt-1 font-medium break-words text-ink">{viewer.email}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Signs in with</dt>
                <dd className="mt-1 font-medium text-ink">
                  {overview.providers.map((p) => PROVIDER_LABELS[p] ?? p).join(" · ") || "Not set"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Member since</dt>
                <dd className="mt-1 font-medium text-ink">{formatDate(overview.createdAt)}</dd>
              </div>
            </dl>
            <div className="mt-6 border-t border-line pt-6">
              <SignOutButton />
            </div>
          </section>
        )}

        <Section
          title="Download your data"
          description={
            <>
              Get a copy of everything we store about you, as a JSON file. {storedSentence} Passwords and sign-in tokens
              are never included.
            </>
          }
        >
          <DownloadDataButton />
        </Section>

        <Section
          title={viewer.isGuest ? "Delete guest data" : "Delete account"}
          description={
            <>
              Permanently delete your {viewer.isGuest ? "guest profile" : "account"} and everything linked to it. This
              takes effect immediately and can&apos;t be undone. Read more in{" "}
              <Link href="/privacy" className="underline underline-offset-4 hover:text-ink">
                privacy &amp; your data
              </Link>
              .
            </>
          }
        >
          <DeleteAccountDialog isGuest={viewer.isGuest} hasPassword={overview.hasPassword} />
        </Section>
      </div>
    </>
  );
}

function AccountSkeleton() {
  return (
    <div aria-label="Loading account" role="status">
      <div className="pt-14 pb-8">
        <Skeleton className="h-3 w-28 rounded-full" />
        <Skeleton className="mt-4 h-11 w-64 rounded-xl" />
      </div>
      <div className="grid gap-4">
        <Skeleton className="h-48 rounded-3xl" />
        <Skeleton className="h-32 rounded-3xl" />
        <Skeleton className="h-32 rounded-3xl" />
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <div className="page-container max-w-4xl">
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}
