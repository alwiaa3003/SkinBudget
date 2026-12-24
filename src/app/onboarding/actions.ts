"use server";

import { db } from "@/lib/db";
import { fieldErrors, onboardingSchema } from "@/lib/validation/onboarding";
import { saveOnboarding } from "@/server/profile";
import { getOrCreateViewerId } from "@/server/session";

export type SaveOnboardingResult =
  | { ok: true }
  | { ok: false; message: string; errors?: Record<string, string> };

/**
 * Validates and saves onboarding answers. Creates a guest session first if the visitor
 * doesn't have one, so onboarding never requires an account.
 */
export async function saveOnboardingAction(input: unknown): Promise<SaveOnboardingResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Some answers need another look.", errors: fieldErrors(parsed.error) };
  }

  try {
    const userId = await getOrCreateViewerId();
    await saveOnboarding(db, userId, parsed.data);
    return { ok: true };
  } catch (error) {
    // Log the failure type only, never the submitted answers.
    console.error("saveOnboardingAction failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, message: "We couldn't save your profile just now. Please try again." };
  }
}
