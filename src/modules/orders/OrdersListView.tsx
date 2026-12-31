"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FiPlus, FiSearch } from "react-icons/fi";
import {
  EmptyState,
  ErrorBanner,
  PaginationControls,
} from "@/components/common/feedback";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/http-client";
import { formatPaiseToINR } from "@/lib/money";
import { canViewFinancials, hasPermission } from "@/lib/permissions";
import { ORDER_STATUSES, type OrderStatus, type Role } from "@/types/domain";

interface OrderListItem {
  id: string;
  orderNumber: string;
  customerName?: string;
  warehouseCode?: string;
  items: Array<{ productId: string; quantity: number }>;
  totalAmount?: number;
  status: OrderStatus;
  createdAt: string;
}

export function OrdersListView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const canCreate = hasPermission(role, "orders:create");
  const showFinancials = canViewFinancials(role);

  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Number(searchParams.get("page") ?? 1) || 1;
  const status = searchParams.get("status") ?? "";
  const search = searchParams.get("search") ?? "";
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";

  const [searchInput, setSearchInput] = useState(search);

  const updateParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    router.replace(`/orders?${params.toString()}`);
  };

  const qs = new URLSearchParams({
    page: String(page),
    limit: "20",
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  }).toString();

  const ordersQuery = useQuery({
    queryKey: ["orders", qs],
    queryFn: () => apiRequest<OrderListItem[]>(`/api/v1/orders?${qs}`),
  });

  const rows = ordersQuery.data?.data ?? [];
  const meta = ordersQuery.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Orders
          </h1>
          <p className="text-xs text-[#64748b]">
            Track retail store orders from draft submission through delivery
          </p>
        </div>

        {canCreate ? (
          <Button asChild size="sm">
            <Link href="/orders/create">
              <FiPlus className="h-3.5 w-3.5" /> Create order
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="stockora-card p-3 flex flex-wrap items-center gap-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ search: searchInput.trim() || null, page: "1" });
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search order number prefix..."
            className="h-9 pl-9 text-xs"
          />
        </form>

        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => updateParams({ status: e.target.value || null, page: "1" })}
          className="h-9 w-[160px] text-xs"
        >
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st.charAt(0) + st.slice(1).toLowerCase()}
            </option>
          ))}
        </Select>

        <Input
          type="date"
          aria-label="From date"
          value={dateFrom}
          onChange={(e) => updateParams({ dateFrom: e.target.value || null, page: "1" })}
          className="h-9 w-[145px] text-xs"
        />
        <Input
          type="date"
          aria-label="To date"
          value={dateTo}
          onChange={(e) => updateParams({ dateTo: e.target.value || null, page: "1" })}
          className="h-9 w-[145px] text-xs"
        />
      </div>

      {ordersQuery.isError ? (
        <ErrorBanner
          message={ordersQuery.error.message}
          onRetry={() => ordersQuery.refetch()}
        />
      ) : null}

      <div className="stockora-card overflow-hidden">
        <div className="stockora-table-wrap">
          <table className="stockora-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th className="text-right">Lines / Units</th>
                <th>Status</th>
                {showFinancials ? <th className="text-right">Total</th> : null}
                <th className="text-right">Created</th>
              </tr>
            </thead>
            <tbody>
              {ordersQuery.isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={showFinancials ? 7 : 6}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={showFinancials ? 7 : 6} className="p-6">
                    <EmptyState
                      title="No orders found"
                      description="Try adjusting your status or date filters."
                      action={
                        canCreate ? (
                          <Button asChild size="sm">
                            <Link href="/orders/create">Create order</Link>
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                rows.map((order) => {
                  const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);
                  return (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-medium text-[#3652b3] hover:underline tabular-nums whitespace-nowrap"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="max-w-[220px] truncate">{order.customerName ?? "—"}</td>
                      <td className="text-xs text-[#475569]">{order.warehouseCode ?? "—"}</td>
                      <td className="text-right tabular-nums text-xs text-[#475569]">
                        {order.items.length} / {totalUnits}
                      </td>
                      <td>
                        <OrderStatusBadge status={order.status} />
                      </td>
                      {showFinancials ? (
                        <td className="text-right tabular-nums font-medium">
                          {order.totalAmount !== undefined
                            ? formatPaiseToINR(order.totalAmount)
                            : "—"}
                        </td>
                      ) : null}
                      <td className="text-right text-xs text-[#64748b] tabular-nums whitespace-nowrap">
                        {new Date(order.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {meta ? (
          <PaginationControls
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            onPageChange={(nextPage) => updateParams({ page: String(nextPage) })}
          />
        ) : null}
      </div>
    </div>
  );
}
