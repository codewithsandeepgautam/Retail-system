import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { StockHistoryView } from "@/modules/inventory/StockHistoryView";

export default function StockHistoryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <StockHistoryView />
    </Suspense>
  );
}
