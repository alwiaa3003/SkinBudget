"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

type Mode = "sign-in" | "sign-up";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8Z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9l3.7-2.7Z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4Z" />
    </svg>
  );
}

/** Better Auth error codes → friendly copy. Anything unknown falls back to a generic message. */
function friendlyError(code: string | undefined, mode: Mode): string {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. Please try again.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "There's already an account with this email. Try signing in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters for your password.";
    case "PASSWORD_TOO_LONG":
      return "That password is too long (128 characters maximum).";
    case "INVALID_EMAIL":
      return "Enter a valid email address.";
    default:
      return mode === "sign-in"
        ? "We couldn't sign you in. Please try again."
        : "We couldn't create your account. Please try again.";
  }
}

export function AuthForm({
  mode,
  googleEnabled,
  redirectTo = "/profile",
}: {
  mode: Mode;
  googleEnabled: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const ids = { name: useId(), email: useId(), password: useId(), error: useId() };
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [googlePending, setGooglePending] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // A plain submit handler rather than a form action: React resets a form after every
    // action, which would wipe the email field when a password is wrong.
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const name = String(formData.get("name") ?? "").trim();

    if (mode === "sign-up" && name.length === 0) return setError("Tell us what to call you.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (mode === "sign-up" && password.length < 8) return setError("Use at least 8 characters for your password.");
    if (password.length === 0) return setError("Enter your password.");

    setError(null);
    startTransition(async () => {
      const { error: authError } =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ email, password, name });
      if (authError) {
        setError(friendlyError(authError.code, mode));
        return;
      }
      // Clear the fields: Next keeps this page mounted in the background after navigating away.
      form.reset();
      toast.success(mode === "sign-in" ? "Welcome back" : "Account created. Your profile is saved.");
      router.push(redirectTo);
      router.refresh();
    });
  };

  const signInWithGoogle = async () => {
    setGooglePending(true);
    const { error: authError } = await authClient.signIn.social({ provider: "google", callbackURL: redirectTo });
    if (authError) {
      setGooglePending(false);
      setError("Google sign-in isn't available right now. Please use email instead.");
    }
  };

  const busy = isPending || googlePending;

  return (
    <div className="grid gap-6">
      {googleEnabled && (
        <>
          <Button type="button" variant="outline" size="lg" onClick={signInWithGoogle} disabled={busy}>
            {googlePending ? <Loader2Icon className="animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={submit} noValidate className="grid gap-4" aria-describedby={error ? ids.error : undefined}>
        {mode === "sign-up" && (
          <div className="grid gap-2">
            <Label htmlFor={ids.name}>Name</Label>
            <Input id={ids.name} name="name" autoComplete="name" maxLength={80} required />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor={ids.email}>Email</Label>
          <Input id={ids.email} name="email" type="email" autoComplete="email" maxLength={254} required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={ids.password}>Password</Label>
          <Input
            id={ids.password}
            name="password"
            type="password"
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            minLength={mode === "sign-up" ? 8 : undefined}
            maxLength={128}
            required
          />
          {mode === "sign-up" && <p className="text-xs text-muted-foreground">At least 8 characters.</p>}
        </div>

        {error && (
          <p id={ids.error} role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" disabled={busy} className="mt-2">
          {isPending && <Loader2Icon className="animate-spin" />}
          {mode === "sign-in" ? "Sign in" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "sign-in" ? (
          <>
            New to SkinBudget?{" "}
            <Link href="/sign-up" className="font-medium text-sage-strong underline-offset-4 hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/sign-in" className="font-medium text-sage-strong underline-offset-4 hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
