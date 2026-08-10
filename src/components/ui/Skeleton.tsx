import { cn } from "@/lib/utils";

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("skeleton", className)} />;

/** Matches the layout of one Open Library search result row. */
export const SearchResultSkeleton = () => (
  <div className="flex gap-3 rounded-xl border border-line bg-surface p-3">
    <Skeleton className="h-[74px] w-12 shrink-0 rounded-md" />
    <div className="min-w-0 flex-1 space-y-2 py-0.5">
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-3 w-2/5" />
      <Skeleton className="h-3 w-1/4" />
    </div>
  </div>
);
