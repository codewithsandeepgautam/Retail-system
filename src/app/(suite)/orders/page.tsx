import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { OrdersListView } from "@/modules/orders/OrdersListView";

export default function OrdersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <OrdersListView />
    </Suspense>
  );
}
