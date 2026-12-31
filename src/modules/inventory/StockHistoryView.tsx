"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  EmptyState,
  ErrorBanner,
  PaginationControls,
} from "@/components/common/feedback";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/http-client";

interface StockHistoryRow {
  id: string;
  warehouseCode: string;
  sku: string;
  productName: string;
  orderId: string | null;
  action: string;
  quantity: number;
  deltaOnHand: number;
  deltaReserved: number;
  actorName: string;
  actorRole: string;
  reason: string;
  createdAt: string;
}

interface WarehouseOption {
  id: string;
  code: string;
  name: string;
}

export function StockHistoryView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Number(searchParams.get("page") ?? 1) || 1;
  const warehouseId = searchParams.get("warehouseId") ?? "";
  const action = searchParams.get("action") ?? "";

  const updateParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    router.replace(`/inventory/stock-history?${params.toString()}`);
  };

  const warehousesQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => apiRequest<WarehouseOption[]>("/api/v1/warehouses"),
  });

  const qs = new URLSearchParams({
    page: String(page),
    limit: "25",
    ...(warehouseId ? { warehouseId } : {}),
    ...(action ? { action } : {}),
  }).toString();

  const historyQuery = useQuery({
    queryKey: ["inventory", "history", qs],
    queryFn: () => apiRequest<StockHistoryRow[]>(`/api/v1/inventory/history?${qs}`),
  });

  const rows = historyQuery.data?.data ?? [];
  const meta = historyQuery.data?.meta;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
          Stock history
        </h1>
        <p className="text-xs text-[#64748b]">
          Append-only audit ledger of every reservation, release, dispatch, and manual adjustment
        </p>
      </div>

      <div className="stockora-card p-3 flex flex-wrap items-center gap-2.5">
        <Select
          aria-label="Filter by warehouse"
          value={warehouseId}
          onChange={(e) => updateParams({ warehouseId: e.target.value || null, page: "1" })}
          className="h-9 w-[180px] text-xs"
        >
          <option value="">All warehouses</option>
          {(warehousesQuery.data?.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by movement action"
          value={action}
          onChange={(e) => updateParams({ action: e.target.value || null, page: "1" })}
          className="h-9 w-[180px] text-xs"
        >
          <option value="">All actions</option>
          <option value="INITIAL_STOCK">Initial stock</option>
          <option value="RESERVE">Reserve</option>
          <option value="RELEASE">Release</option>
          <option value="DISPATCH">Dispatch</option>
          <option value="ADJUSTMENT_IN">Adjustment in</option>
          <option value="ADJUSTMENT_OUT">Adjustment out</option>
        </Select>
      </div>

      {historyQuery.isError ? (
        <ErrorBanner
          message={historyQuery.error.message}
          onRetry={() => historyQuery.refetch()}
        />
      ) : null}

      <div className="stockora-card overflow-hidden">
        <div className="stockora-table-wrap">
          <table className="stockora-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Product</th>
                <th>Warehouse</th>
                <th className="text-right">Δ On hand</th>
                <th className="text-right">Δ Reserved</th>
                <th>Reason</th>
                <th>Actor</th>
              </tr>
            </thead>
            <tbody>
              {historyQuery.isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6">
                    <EmptyState
                      title="No stock movements found"
                      description="Stock movements are automatically appended whenever orders reserve, dispatch, release, or stock is adjusted."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((entry) => (
                  <tr key={entry.id}>
                    <td className="text-xs text-[#64748b] tabular-nums whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="text-xs font-medium whitespace-nowrap">
                      {entry.action.replaceAll("_", " ")}
                    </td>
                    <td>
                      <p className="text-xs font-medium text-[#182233]">{entry.productName}</p>
                      <p className="font-mono text-[11px] text-[#64748b]">{entry.sku}</p>
                    </td>
                    <td className="text-xs text-[#475569]">{entry.warehouseCode}</td>
                    <td
                      className={`text-right tabular-nums text-xs font-medium ${
                        entry.deltaOnHand > 0
                          ? "text-[#166534]"
                          : entry.deltaOnHand < 0
                            ? "text-[#991b1b]"
                            : "text-[#64748b]"
                      }`}
                    >
                      {entry.deltaOnHand > 0 ? `+${entry.deltaOnHand}` : entry.deltaOnHand}
                    </td>
                    <td
                      className={`text-right tabular-nums text-xs font-medium ${
                        entry.deltaReserved > 0
                          ? "text-[#3652b3]"
                          : entry.deltaReserved < 0
                            ? "text-[#92400e]"
                            : "text-[#64748b]"
                      }`}
                    >
                      {entry.deltaReserved > 0 ? `+${entry.deltaReserved}` : entry.deltaReserved}
                    </td>
                    <td className="max-w-[260px] text-xs text-[#475569]">
                      <span className="line-clamp-2">{entry.reason}</span>
                      {entry.orderId ? (
                        <Link
                          href={`/orders/${entry.orderId}`}
                          className="text-[11px] font-medium text-[#3652b3] hover:underline"
                        >
                          Open order
                        </Link>
                      ) : null}
                    </td>
                    <td className="text-xs whitespace-nowrap">
                      <p className="text-[#182233]">{entry.actorName}</p>
                      <p className="text-[11px] text-[#64748b]">{entry.actorRole}</p>
                    </td>
                  </tr>
                ))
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
