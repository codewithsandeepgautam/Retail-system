import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomersView } from "@/modules/customers/CustomersView";

export default function CustomersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <CustomersView />
    </Suspense>
  );
}
