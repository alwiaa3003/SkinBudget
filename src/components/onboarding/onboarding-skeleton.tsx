import { Skeleton } from "@/components/ui/skeleton";

export function OnboardingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-2xl" aria-label="Loading" role="status">
      <Skeleton className="h-4 w-40 rounded-full" />
      <div className="mt-3 flex gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-1.5 flex-1 rounded-full" />
        ))}
      </div>
      <Skeleton className="mt-10 h-10 w-4/5 rounded-xl" />
      <Skeleton className="mt-4 h-5 w-3/5 rounded-full" />
      <Skeleton className="mt-9 h-56 rounded-3xl" />
    </div>
  );
}
