"use client";

import { ErrorState } from "@/components/shared/error-state";

export default function MainError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="page-container">
      <ErrorState error={error} retry={retry} />
    </div>
  );
}
