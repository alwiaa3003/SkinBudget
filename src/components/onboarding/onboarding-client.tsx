"use client";

import dynamic from "next/dynamic";
import type { OnboardingInput } from "@/lib/validation/onboarding";
import { OnboardingSkeleton } from "./onboarding-skeleton";

const OnboardingWizard = dynamic(() => import("./onboarding-wizard").then((m) => m.OnboardingWizard), {
  ssr: false,
  loading: () => <OnboardingSkeleton />,
});

export function OnboardingClient(props: { initial: OnboardingInput | null; isGuest: boolean }) {
  return <OnboardingWizard {...props} />;
}
