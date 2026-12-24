"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { DownloadIcon, Loader2Icon, LogOutIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const { error } = await authClient.signOut();
        if (error) {
          setPending(false);
          toast.error("Couldn't sign you out. Please try again.");
          return;
        }
        toast.success("Signed out");
        router.push("/");
        router.refresh();
      }}
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <LogOutIcon />} Sign out
    </Button>
  );
}

export function DownloadDataButton() {
  return (
    <Button asChild variant="outline">
      {/* A plain link: the route responds with Content-Disposition: attachment. */}
      <a href="/api/account/export" download>
        <DownloadIcon /> Download my data
      </a>
    </Button>
  );
}

function deleteErrorMessage(code: string | undefined): string {
  switch (code) {
    case "INVALID_PASSWORD":
      return "That password isn't right. Please try again.";
    case "SESSION_EXPIRED":
    case "SESSION_NOT_FRESH":
      return "For your security, please sign out, sign back in, and then delete your account within a day.";
    default:
      return "We couldn't delete your data. Please try again.";
  }
}

export function DeleteAccountDialog({ isGuest, hasPassword }: { isGuest: boolean; hasPassword: boolean }) {
  const router = useRouter();
  const passwordId = useId();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const needsPassword = !isGuest && hasPassword;

  const onOpenChange = (next: boolean) => {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setPassword("");
      setError(null);
    }
  };

  const confirm = async () => {
    if (needsPassword && password.length === 0) {
      setError("Enter your password to confirm.");
      return;
    }
    setPending(true);
    setError(null);
    const { error: authError } = isGuest
      ? await authClient.deleteAnonymousUser()
      : await authClient.deleteUser(needsPassword ? { password } : {});
    if (authError) {
      setPending(false);
      setError(deleteErrorMessage(authError.code));
      return;
    }
    setOpen(false);
    setPassword("");
    toast.success(isGuest ? "Your guest data has been deleted" : "Your account and data have been deleted");
    router.push("/");
    router.refresh();
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">
          <Trash2Icon /> {isGuest ? "Delete guest data" : "Delete account"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[calc(100%-2.5rem)] gap-5 rounded-3xl p-6 data-[size=default]:max-w-[calc(100%-2.5rem)] data-[size=default]:sm:max-w-md">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="font-display text-2xl font-normal text-ink">
            {isGuest ? "Delete your guest data?" : "Delete your account?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
            This permanently removes your skin profile, budget, products you&apos;ve added and any saved plans
            {isGuest ? "" : ", along with your account and sign-in details"}. It can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {needsPassword && (
          <div className="grid gap-2">
            <Label htmlFor={passwordId}>Your password</Label>
            <Input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void confirm();
                }
              }}
              aria-describedby={error ? errorId : undefined}
              aria-invalid={Boolean(error)}
              maxLength={128}
              disabled={pending}
            />
          </div>
        )}
        {!isGuest && !hasPassword && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            For your security, this only works if you signed in within the last day.
          </p>
        )}

        {error && (
          <p id={errorId} role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <AlertDialogFooter className="-mx-6 -mb-6 rounded-b-3xl border-line bg-canvas px-6 py-4">
          <AlertDialogCancel variant="ghost" disabled={pending}>
            Keep my data
          </AlertDialogCancel>
          {/* A plain button (not AlertDialogAction) so the dialog stays open if deletion fails. */}
          <Button variant="destructive" onClick={() => void confirm()} disabled={pending}>
            {pending && <Loader2Icon className="animate-spin" />}
            Delete permanently
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
