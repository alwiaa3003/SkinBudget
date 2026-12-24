import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm } from "@/components/auth/auth-form";
import { isGoogleEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Save your plan"
      description="A free account keeps your plan, products, budget and preferences across devices. Anything you've set up as a guest moves across automatically."
    >
      <AuthForm mode="sign-up" googleEnabled={isGoogleEnabled} />
      <p className="mt-6 border-t border-line pt-5 text-xs leading-relaxed text-muted-foreground">
        We only store what&apos;s needed to plan your routine, and you can delete your account and data at any time. See{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          privacy &amp; your data
        </Link>
        .
      </p>
    </AuthCard>
  );
}
