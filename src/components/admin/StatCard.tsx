import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  hint,
  loading = false,
}: {
  label: string;
  value: string;
  delta?: number;
  icon: LucideIcon;
  hint?: string;
  loading?: boolean;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className="panel group relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {loading ? (
            <Skeleton className="mt-2 h-7 w-24" />
          ) : (
            <p
              className="num mt-1.5 truncate text-xl font-bold tracking-tight sm:text-2xl"
              title={value}
            >
              {value}
            </p>
          )}
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4.5" />
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs">
        {loading ? (
          <Skeleton className="h-4 w-28" />
        ) : (
          <>
            {delta !== undefined && (
              <span
                className={cn(
                  "num inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold",
                  up ? "bg-success/12 text-success" : "bg-destructive/10 text-destructive",
                )}
              >
                {up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {up ? "+" : ""}
                {delta}%
              </span>
            )}
            {hint && <span className="truncate text-muted-foreground">{hint}</span>}
          </>
        )}
      </div>
    </div>
  );
}
