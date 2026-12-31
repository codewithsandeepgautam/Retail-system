import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { canViewFinancials } from "@/lib/permissions";
import { Inventory } from "@/modules/inventory/inventory.model";
import { Order } from "@/modules/orders/order.model";
import { PENDING_ORDER_STATUSES, REVENUE_ORDER_STATUSES } from "@/modules/orders/state-machine";
import type { AuthContext } from "@/types/domain";

export interface DashboardDateRange {
  from: Date;
  to: Date;
  days: number;
}

export function resolveDateRange(rangeParam?: string | null): DashboardDateRange {
  const days =
    rangeParam === "7d" ? 7 : rangeParam === "90d" ? 90 : rangeParam === "365d" ? 365 : 30;
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from, to, days };
}

export async function getDashboardSummary(ctx: AuthContext, rangeParam?: string | null) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const { from, to, days } = resolveDateRange(rangeParam);
  const includeFinancials = canViewFinancials(ctx.role);

  const [orderAgg, pendingCount, lowStockAgg, warehouseTotals] = await Promise.all([
    Order.aggregate<{ _id: null; totalOrders: number; orderValue: number; dispatchedOrders: number }>([
      {
        $match: {
          tenantId: tenantOid,
          createdAt: { $gte: from, $lte: to },
        },
      },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          orderValue: {
            $sum: {
              $cond: [
                { $in: ["$status", [...REVENUE_ORDER_STATUSES]] },
                "$totalAmount",
                0,
              ],
            },
          },
          dispatchedOrders: {
            $sum: {
              $cond: [{ $in: ["$status", ["DISPATCHED", "DELIVERED"]] }, 1, 0],
            },
          },
        },
      },
    ]),
    Order.countDocuments({
      tenantId: tenantOid,
      status: { $in: [...PENDING_ORDER_STATUSES] },
    }),
    Inventory.aggregate<{ count: number }>([
      { $match: { tenantId: tenantOid } },
      {
        $lookup: {
          from: "products",
          let: { pid: "$productId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$_id", "$$pid"] },
                    { $eq: ["$tenantId", tenantOid] },
                    { $eq: ["$active", true] },
                  ],
                },
              },
            },
            { $project: { reorderLevel: 1 } },
          ],
          as: "product",
        },
      },
      { $unwind: "$product" },
      {
        $match: {
          $expr: {
            $lte: [{ $subtract: ["$onHand", "$reserved"] }, "$product.reorderLevel"],
          },
        },
      },
      { $count: "count" },
    ]),
    Inventory.aggregate<{
      _id: null;
      totalOnHand: number;
      totalReserved: number;
    }>([
      { $match: { tenantId: tenantOid } },
      {
        $group: {
          _id: null,
          totalOnHand: { $sum: "$onHand" },
          totalReserved: { $sum: "$reserved" },
        },
      },
    ]),
  ]);

  const metrics = orderAgg[0];
  const stock = warehouseTotals[0];

  return {
    range: { from: from.toISOString(), to: to.toISOString(), days },
    totalOrders: metrics?.totalOrders ?? 0,
    dispatchedOrders: metrics?.dispatchedOrders ?? 0,
    pendingOrders: pendingCount,
    lowStockCount: lowStockAgg[0]?.count ?? 0,
    totalOnHandUnits: stock?.totalOnHand ?? 0,
    totalReservedUnits: stock?.totalReserved ?? 0,
    totalAvailableUnits: (stock?.totalOnHand ?? 0) - (stock?.totalReserved ?? 0),
    ...(includeFinancials
      ? { orderValuePaise: metrics?.orderValue ?? 0 }
      : {}),
  };
}

export async function getTopProducts(
  ctx: AuthContext,
  options?: { range?: string | null; limit?: number },
) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const { from, to } = resolveDateRange(options?.range);
  const limit = Math.min(Math.max(options?.limit ?? 8, 1), 20);
  const includeFinancials = canViewFinancials(ctx.role);

  const rows = await Order.aggregate<{
    _id: mongoose.Types.ObjectId;
    sku: string;
    productName: string;
    unitsSold: number;
    revenuePaise: number;
  }>([
    {
      $match: {
        tenantId: tenantOid,
        status: { $in: ["APPROVED", "PACKED", "DISPATCHED", "DELIVERED"] },
        createdAt: { $gte: from, $lte: to },
      },
    },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.productId",
        sku: { $first: "$items.sku" },
        productName: { $first: "$items.productName" },
        unitsSold: { $sum: "$items.quantity" },
        revenuePaise: { $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] } },
      },
    },
    { $sort: { unitsSold: -1, _id: 1 } },
    { $limit: limit },
  ]);

  return rows.map((row) => ({
    productId: row._id.toString(),
    sku: row.sku,
    productName: row.productName,
    unitsSold: row.unitsSold,
    ...(includeFinancials ? { revenuePaise: row.revenuePaise } : {}),
  }));
}

export async function getOrderTrends(ctx: AuthContext, rangeParam?: string | null) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const { from, to } = resolveDateRange(rangeParam);
  const includeFinancials = canViewFinancials(ctx.role);

  const rows = await Order.aggregate<{
    _id: string;
    orders: number;
    dispatched: number;
    valuePaise: number;
  }>([
    {
      $match: {
        tenantId: tenantOid,
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        orders: { $sum: 1 },
        dispatched: {
          $sum: {
            $cond: [{ $in: ["$status", ["DISPATCHED", "DELIVERED"]] }, 1, 0],
          },
        },
        valuePaise: {
          $sum: {
            $cond: [
              { $in: ["$status", [...REVENUE_ORDER_STATUSES]] },
              "$totalAmount",
              0,
            ],
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((row) => ({
    date: row._id,
    orders: row.orders,
    dispatched: row.dispatched,
    ...(includeFinancials ? { valuePaise: row.valuePaise } : {}),
  }));
}
