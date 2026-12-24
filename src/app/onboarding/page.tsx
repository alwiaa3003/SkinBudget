import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingClient } from "@/components/onboarding/onboarding-client";
import { OnboardingSkeleton } from "@/components/onboarding/onboarding-skeleton";
import { db } from "@/lib/db";
import { getProfileAndBudget, toOnboardingInput } from "@/server/profile";
import { getViewer } from "@/server/session";

export const metadata: Metadata = {
  title: "Set up your profile",
};

async function OnboardingLoader() {
  const viewer = await getViewer();
  let initial = null;
  let savedAt = "unsaved";
  if (viewer) {
    const { profile, budget } = await getProfileAndBudget(db, viewer.id);
    if (profile && budget) {
      initial = toOnboardingInput(profile, budget);
      savedAt = String(Math.max(profile.updatedAt.getTime(), budget.updatedAt.getTime()));
    }
  }
  // Next keeps visited routes mounted in the background so their state survives back/forward
  // navigation. Keying the wizard on who is signed in and when the profile was last saved
  // means a returning visitor never sees stale answers, or someone else's.
  const key = `${viewer?.id ?? "anonymous"}:${savedAt}`;
  return <OnboardingClient key={key} initial={initial} isGuest={!viewer || viewer.isGuest} />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingSkeleton />}>
      <OnboardingLoader />
    </Suspense>
  );
}
