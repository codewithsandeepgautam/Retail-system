import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-[6px] bg-[#eceff4]", className)}
      aria-hidden="true"
    />
  );
}
