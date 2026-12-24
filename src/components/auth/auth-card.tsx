import type { ReactNode } from "react";

export function AuthCard({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <div className="page-container flex justify-center pt-12 sm:pt-20">
      <div className="w-full max-w-md">
        <h1 className="text-center font-display text-[2.4rem] leading-tight text-ink">{title}</h1>
        <div className="mt-3 text-center text-base leading-relaxed text-muted-foreground">{description}</div>
        <div className="mt-8 rounded-3xl border border-line bg-surface p-6 shadow-soft sm:p-8">{children}</div>
      </div>
    </div>
  );
}
