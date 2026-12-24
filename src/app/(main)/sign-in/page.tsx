import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm } from "@/components/auth/auth-form";
import { isGoogleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to see your saved profile. If you've been using SkinBudget as a guest, your latest answers come with you."
    >
      <AuthForm mode="sign-in" googleEnabled={isGoogleEnabled} />
    </AuthCard>
  );
}
