"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FiArrowRight } from "react-icons/fi";
import { ErrorBanner } from "@/components/common/feedback";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/http-client";
import { formatCompactINR, formatPaiseToINR } from "@/lib/money";
import { canViewFinancials } from "@/lib/permissions";
import type { OrderStatus, Role } from "@/types/domain";

interface SummaryData {
  range: { from: string; to: string; days: number };
  totalOrders: number;
  dispatchedOrders: number;
  pendingOrders: number;
  lowStockCount: number;
  totalOnHandUnits: number;
  totalReservedUnits: number;
  totalAvailableUnits: number;
  orderValuePaise?: number;
}

interface TopProduct {
  productId: string;
  sku: string;
  productName: string;
  unitsSold: number;
  revenuePaise?: number;
}

interface TrendPoint {
  date: string;
  orders: number;
  dispatched: number;
  valuePaise?: number;
}

interface RecentOrder {
  id: string;
  orderNumber: string;
  customerName?: string;
  warehouseCode?: string;
  status: OrderStatus;
  totalAmount?: number;
  createdAt: string;
}

export function DashboardView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const showFinancials = canViewFinancials(role);
  const router = useRouter();
  const searchParams = useSearchParams();
  const range = searchParams.get("range") || "30d";

  const summaryQuery = useQuery({
    queryKey: ["dashboard", "summary", range],
    queryFn: () => apiRequest<SummaryData>(`/api/v1/dashboard/summary?range=${range}`),
  });

  const trendsQuery = useQuery({
    queryKey: ["dashboard", "trends", range],
    queryFn: () => apiRequest<TrendPoint[]>(`/api/v1/dashboard/order-trends?range=${range}`),
  });

  const topProductsQuery = useQuery({
    queryKey: ["dashboard", "top-products", range],
    queryFn: () => apiRequest<TopProduct[]>(`/api/v1/dashboard/top-products?range=${range}&limit=6`),
  });

  const recentOrdersQuery = useQuery({
    queryKey: ["orders", "recent"],
    queryFn: () => apiRequest<RecentOrder[]>(`/api/v1/orders?page=1&limit=7`),
  });

  const summary = summaryQuery.data?.data;
  const trends = trendsQuery.data?.data ?? [];
  const topProducts = topProductsQuery.data?.data ?? [];
  const recentOrders = recentOrdersQuery.data?.data ?? [];

  const handleRangeChange = (nextRange: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", nextRange);
    router.replace(`/dashboard?${params.toString()}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Dashboard
          </h1>
          <p className="text-xs text-[#64748b]">
            Live operational snapshot for {session?.user?.tenantName ?? "your workspace"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="dashboard-range" className="text-xs text-[#64748b]">
            Period
          </label>
          <Select
            id="dashboard-range"
            value={range}
            onChange={(e) => handleRangeChange(e.target.value)}
            className="h-9 w-[140px] text-xs"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="365d">Last 12 months</option>
          </Select>
        </div>
      </div>

      {summaryQuery.isError ? (
        <ErrorBanner
          message={summaryQuery.error.message}
          onRetry={() => summaryQuery.refetch()}
        />
      ) : null}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="stockora-card p-4">
          <p className="text-xs font-medium text-[#64748b]">
            {showFinancials ? "Order value" : "Available units"}
          </p>
          {summaryQuery.isLoading ? (
            <Skeleton className="mt-2 h-7 w-28" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#182233]">
              {showFinancials
                ? formatCompactINR(summary?.orderValuePaise ?? 0)
                : (summary?.totalAvailableUnits ?? 0).toLocaleString("en-IN")}
            </p>
          )}
          <p className="mt-1 text-[11px] text-[#64748b] tabular-nums">
            {showFinancials
              ? `${summary?.totalOrders ?? 0} total orders in period`
              : `${summary?.totalReservedUnits ?? 0} reserved of ${summary?.totalOnHandUnits ?? 0}`}
          </p>
        </div>

        <div className="stockora-card p-4">
          <p className="text-xs font-medium text-[#64748b]">Pending orders</p>
          {summaryQuery.isLoading ? (
            <Skeleton className="mt-2 h-7 w-16" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#182233]">
              {(summary?.pendingOrders ?? 0).toLocaleString("en-IN")}
            </p>
          )}
          <p className="mt-1 text-[11px] text-[#64748b]">
            Submitted, approved, or packed
          </p>
        </div>

        <div className="stockora-card p-4">
          <p className="text-xs font-medium text-[#64748b]">Dispatched & delivered</p>
          {summaryQuery.isLoading ? (
            <Skeleton className="mt-2 h-7 w-16" />
          ) : (
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#182233]">
              {(summary?.dispatchedOrders ?? 0).toLocaleString("en-IN")}
            </p>
          )}
          <p className="mt-1 text-[11px] text-[#64748b]">
            Completed shipments in period
          </p>
        </div>

        <div className="stockora-card p-4">
          <p className="text-xs font-medium text-[#64748b]">Low stock SKUs</p>
          {summaryQuery.isLoading ? (
            <Skeleton className="mt-2 h-7 w-16" />
          ) : (
            <p
              className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${
                (summary?.lowStockCount ?? 0) > 0 ? "text-[#92400e]" : "text-[#166534]"
              }`}
            >
              {(summary?.lowStockCount ?? 0).toLocaleString("en-IN")}
            </p>
          )}
          <Link
            href="/inventory/products?lowStockOnly=true"
            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#3652b3] hover:underline"
          >
            Review inventory <FiArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Chart + Top Products */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="stockora-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#182233]">Order volume trend</h2>
              <p className="text-xs text-[#64748b]">
                Daily orders created vs dispatched
              </p>
            </div>
          </div>

          {trendsQuery.isLoading ? (
            <Skeleton className="h-[260px] w-full" />
          ) : trends.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center text-xs text-[#64748b]">
              No order activity recorded for this period.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#eef1f6" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    tickFormatter={(v: string) => v.slice(5)}
                    axisLine={{ stroke: "#e3e7ee" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "6px",
                      border: "1px solid #e3e7ee",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="orders"
                    name="Orders"
                    stroke="#3652b3"
                    fill="#eef2fc"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="dispatched"
                    name="Dispatched"
                    stroke="#166534"
                    fill="#ecfdf3"
                    strokeWidth={1.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="stockora-card p-5">
          <h2 className="text-sm font-semibold text-[#182233]">Top products</h2>
          <p className="mb-4 text-xs text-[#64748b]">Ranked by units ordered</p>

          {topProductsQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : topProducts.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748b]">
              No approved orders in this period.
            </p>
          ) : (
            <ul className="divide-y divide-[#eef1f6]">
              {topProducts.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#182233]">
                      {item.productName}
                    </p>
                    <p className="text-[11px] text-[#64748b] tabular-nums">{item.sku}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold tabular-nums text-[#182233]">
                      {item.unitsSold.toLocaleString("en-IN")} units
                    </p>
                    {showFinancials && item.revenuePaise !== undefined ? (
                      <p className="text-[11px] text-[#64748b] tabular-nums">
                        {formatCompactINR(item.revenuePaise)}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="stockora-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e3e7ee] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#182233]">Recent orders</h2>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#3652b3] hover:underline"
          >
            View all orders <FiArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="stockora-table-wrap">
          <table className="stockora-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Warehouse</th>
                <th>Status</th>
                {showFinancials ? <th className="text-right">Total</th> : null}
                <th className="text-right">Created</th>
              </tr>
            </thead>
            <tbody>
              {recentOrdersQuery.isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={showFinancials ? 6 : 5}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : recentOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 6 : 5}
                    className="py-8 text-center text-xs text-[#64748b]"
                  >
                    No orders found yet.
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        href={`/orders/${order.id}`}
                        className="font-medium text-[#3652b3] hover:underline tabular-nums"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="max-w-[200px] truncate">{order.customerName ?? "—"}</td>
                    <td className="text-xs text-[#475569]">{order.warehouseCode ?? "—"}</td>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
