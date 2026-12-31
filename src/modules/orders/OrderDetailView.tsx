"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { FiArrowLeft } from "react-icons/fi";
import { toast } from "sonner";
import { ErrorBanner } from "@/components/common/feedback";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, apiRequest, createIdempotencyKey } from "@/lib/http-client";
import { formatPaiseToINR } from "@/lib/money";
import { canViewFinancials } from "@/lib/permissions";
import { getAvailableActions } from "@/modules/orders/state-machine";
import type { OrderAction, OrderStatus, Role } from "@/types/domain";

interface OrderDetail {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseName?: string;
  items: Array<{
    productId: string;
    sku: string;
    productName: string;
    quantity: number;
    unitPrice?: number;
  }>;
  totalAmount?: number;
  status: OrderStatus;
  version: number;
  notes: string;
  lastActionReason: string;
  createdAt: string;
  updatedAt: string;
}

interface TimelineEvent {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorName: string;
  actorRole: string;
  reason: string;
  createdAt: string;
}

const ACTION_META: Record<
  OrderAction,
  { label: string; description: string; variant: "default" | "danger-outline" | "outline"; requiresReason: boolean }
> = {
  submit: {
    label: "Submit order",
    description: "Locks line items and warehouse, and sends this order for Admin approval. Stock is not reserved yet.",
    variant: "default",
    requiresReason: false,
  },
  approve: {
    label: "Approve & reserve stock",
    description: "Atomically reserves requested quantities across all lines. Fails cleanly if any SKU lacks available stock.",
    variant: "default",
    requiresReason: false,
  },
  reject: {
    label: "Reject order",
    description: "Declines this submitted order without reserving any stock. Reason is required.",
    variant: "danger-outline",
    requiresReason: true,
  },
  pack: {
    label: "Mark packed",
    description: "Records that all reserved items are picked and packed for dispatch.",
    variant: "default",
    requiresReason: false,
  },
  dispatch: {
    label: "Dispatch order",
    description: "Atomically deducts on-hand and reserved quantities from the assigned warehouse.",
    variant: "default",
    requiresReason: false,
  },
  deliver: {
    label: "Mark delivered",
    description: "Confirms final delivery to the retail store. No stock quantities change.",
    variant: "default",
    requiresReason: false,
  },
  cancel: {
    label: "Cancel order",
    description: "Releases all reserved quantities back to available stock without modifying on-hand stock. Reason is required.",
    variant: "danger-outline",
    requiresReason: true,
  },
};

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const showFinancials = canViewFinancials(role);
  const queryClient = useQueryClient();

  const [pendingAction, setPendingAction] = useState<OrderAction | null>(null);
  const [reason, setReason] = useState("");
  const [conflictDetail, setConflictDetail] = useState<string | null>(null);
  // Keep one idempotency key per action attempt so retries safely replay the same key.
  const idempotencyRef = useRef<{ action: OrderAction; key: string } | null>(null);

  const orderQuery = useQuery({
    queryKey: ["orders", "detail", orderId],
    queryFn: () => apiRequest<OrderDetail>(`/api/v1/orders/${orderId}`),
  });

  const timelineQuery = useQuery({
    queryKey: ["orders", "timeline", orderId],
    queryFn: () => apiRequest<TimelineEvent[]>(`/api/v1/orders/${orderId}/timeline`),
  });

  const actionMutation = useMutation({
    mutationFn: async (params: { action: OrderAction; reason: string }) => {
      if (
        !idempotencyRef.current ||
        idempotencyRef.current.action !== params.action
      ) {
        idempotencyRef.current = {
          action: params.action,
          key: createIdempotencyKey(params.action),
        };
      }

      return apiRequest<OrderDetail>(`/api/v1/orders/${orderId}/${params.action}`, {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyRef.current.key,
        },
        body: JSON.stringify(
          params.reason.trim() ? { reason: params.reason.trim() } : {},
        ),
      });
    },
    onSuccess: (_res, vars) => {
      idempotencyRef.current = null;
      setConflictDetail(null);
      setPendingAction(null);
      setReason("");
      toast.success(`Order ${vars.action} completed`);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: Error) => {
      if (err instanceof ApiClientError && err.statusCode === 409) {
        // Conflict means state/stock changed — clear key for next fresh attempt and refetch live data.
        idempotencyRef.current = null;
        setConflictDetail(err.message);
        queryClient.invalidateQueries({ queryKey: ["orders"] });
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      }
      toast.error(err.message);
    },
  });

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data?.data) {
    return (
      <div className="space-y-4">
        <ErrorBanner
          message={orderQuery.error?.message ?? "Order not found"}
          onRetry={() => orderQuery.refetch()}
        />
        <Button asChild variant="outline" size="sm">
          <Link href="/orders">Back to orders</Link>
        </Button>
      </div>
    );
  }

  const order = orderQuery.data.data;
  const availableActions = getAvailableActions(order.status, role);
  const timeline = timelineQuery.data?.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748b] hover:text-[#182233]"
          >
            <FiArrowLeft className="h-3.5 w-3.5" /> Back to orders
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight tabular-nums text-[#182233]">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-[#64748b]">
            {order.customerName ?? "Customer"} · Warehouse{" "}
            <span className="font-medium text-[#3f4d63]">
              {order.warehouseCode ?? order.warehouseId}
            </span>{" "}
            · Version {order.version}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableActions.map((action) => {
            const meta = ACTION_META[action];
            return (
              <Button
                key={action}
                variant={meta.variant}
                size="sm"
                onClick={() => {
                  setReason("");
                  setPendingAction(action);
                }}
              >
                {meta.label}
              </Button>
            );
          })}
        </div>
      </div>

      {conflictDetail ? (
        <ErrorBanner
          message={conflictDetail}
          onRetry={() => {
            setConflictDetail(null);
            orderQuery.refetch();
            timelineQuery.refetch();
          }}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="stockora-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#e3e7ee] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#182233]">Order items</h2>
              <span className="text-xs text-[#64748b] tabular-nums">
                {order.items.length} SKU{order.items.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="stockora-table-wrap">
              <table className="stockora-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th className="text-right">Qty</th>
                    {showFinancials ? <th className="text-right">Unit price</th> : null}
                    {showFinancials ? <th className="text-right">Line total</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="font-mono text-xs text-[#475569]">{item.sku}</td>
                      <td className="font-medium text-[#182233]">{item.productName}</td>
                      <td className="text-right tabular-nums">{item.quantity}</td>
                      {showFinancials ? (
                        <td className="text-right tabular-nums text-xs">
                          {item.unitPrice !== undefined
                            ? formatPaiseToINR(item.unitPrice)
                            : "—"}
                        </td>
                      ) : null}
                      {showFinancials ? (
                        <td className="text-right tabular-nums font-medium">
                          {item.unitPrice !== undefined
                            ? formatPaiseToINR(item.unitPrice * item.quantity)
                            : "—"}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {showFinancials && order.totalAmount !== undefined ? (
              <div className="flex items-center justify-end gap-4 border-t border-[#e3e7ee] bg-[#fafbfc] px-5 py-3">
                <span className="text-xs font-medium text-[#64748b]">Order total</span>
                <span className="text-base font-semibold tabular-nums text-[#182233]">
                  {formatPaiseToINR(order.totalAmount)}
                </span>
              </div>
            ) : null}
          </div>

          {order.notes || order.lastActionReason ? (
            <div className="stockora-card p-5 space-y-2 text-xs">
              {order.notes ? (
                <div>
                  <span className="font-medium text-[#64748b]">Order notes: </span>
                  <span className="text-[#182233]">{order.notes}</span>
                </div>
              ) : null}
              {order.lastActionReason ? (
                <div>
                  <span className="font-medium text-[#64748b]">Last transition note: </span>
                  <span className="text-[#182233]">{order.lastActionReason}</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Order Timeline */}
        <div className="stockora-card p-5 h-fit">
          <h2 className="mb-4 text-sm font-semibold text-[#182233]">Timeline</h2>
          {timelineQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : timeline.length === 0 ? (
            <p className="text-xs text-[#64748b]">No events recorded yet.</p>
          ) : (
            <ol className="relative space-y-4 border-l border-[#e3e7ee] pl-4">
              {timeline.map((event) => (
                <li key={event.id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#3652b3]" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[#182233]">
                      {event.toStatus.charAt(0) + event.toStatus.slice(1).toLowerCase()}
                    </span>
                    {event.fromStatus ? (
                      <span className="text-[11px] text-[#64748b]">
                        from {event.fromStatus.toLowerCase()}
                      </span>
                    ) : null}
                  </div>
                  {event.reason ? (
                    <p className="mt-0.5 text-[#475569]">{event.reason}</p>
                  ) : null}
                  <p className="mt-0.5 text-[11px] text-[#64748b]">
                    {event.actorName} ({event.actorRole}) ·{" "}
                    {new Date(event.createdAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Confirmation Dialog */}
      <Dialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && !actionMutation.isPending && setPendingAction(null)}
      >
        <DialogContent
          title={pendingAction ? ACTION_META[pendingAction].label : "Confirm action"}
          description={pendingAction ? ACTION_META[pendingAction].description : undefined}
        >
          {pendingAction ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (ACTION_META[pendingAction].requiresReason && reason.trim().length < 3) {
                  toast.error("Please provide a reason (at least 3 characters).");
                  return;
                }
                actionMutation.mutate({ action: pendingAction, reason });
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="action-reason">
                  {ACTION_META[pendingAction].requiresReason
                    ? "Reason (required)"
                    : "Note (optional)"}
                </Label>
                <Textarea
                  id="action-reason"
                  placeholder={
                    ACTION_META[pendingAction].requiresReason
                      ? "Explain why this order is being rejected or cancelled..."
                      : "Optional operational note..."
                  }
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  disabled={actionMutation.isPending}
                  onClick={() => setPendingAction(null)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant={
                    pendingAction === "reject" || pendingAction === "cancel"
                      ? "danger"
                      : "default"
                  }
                  disabled={actionMutation.isPending}
                >
                  {actionMutation.isPending
                    ? "Processing..."
                    : ACTION_META[pendingAction].label}
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
