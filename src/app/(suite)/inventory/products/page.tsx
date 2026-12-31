import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InventoryProductsView } from "@/modules/inventory/InventoryProductsView";

export default function InventoryProductsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <InventoryProductsView />
    </Suspense>
  );
}
