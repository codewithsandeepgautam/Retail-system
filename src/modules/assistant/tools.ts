import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { canViewFinancials } from "@/lib/permissions";
import { escapePrefixRegex } from "@/lib/validation";
import { calculateStockRunoutForecast } from "@/modules/assistant/forecast";
import { getDashboardSummary, getTopProducts } from "@/modules/dashboard/service";
import { Inventory } from "@/modules/inventory/inventory.model";
import { StockMovement } from "@/modules/inventory/stock-movement.model";
import { Warehouse } from "@/modules/inventory/warehouse.model";
import { Order } from "@/modules/orders/order.model";
import { PENDING_ORDER_STATUSES } from "@/modules/orders/state-machine";
import { Product } from "@/modules/products/model";
import type { AuthContext } from "@/types/domain";

const MAX_TOOL_RESULTS = 15;

export const getLowStockArgsSchema = z.object({
  warehouseCode: z.string().trim().max(32).optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_RESULTS).default(10),
});

export const getPendingOrdersArgsSchema = z.object({
  minAmountRupees: z.number().min(0).max(100_000_000).optional(),
  status: z.enum(["SUBMITTED", "APPROVED", "PACKED"]).optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_RESULTS).default(10),
});

export const getTopSellingArgsSchema = z.object({
  days: z.number().int().min(7).max(365).default(30),
  limit: z.number().int().min(1).max(MAX_TOOL_RESULTS).default(8),
});

export const getWarehouseStockArgsSchema = z.object({
  warehouseCode: z.string().trim().max(32).optional(),
  search: z.string().trim().max(60).optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_RESULTS).default(10),
});

export const getOrderSummaryArgsSchema = z.object({
  days: z.number().int().min(7).max(365).default(30),
});

export const getStockRunoutArgsSchema = z.object({
  skuOrName: z.string().trim().min(1).max(80),
  periodDays: z.number().int().min(7).max(180).default(30),
});

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export const ASSISTANT_TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "getLowStockProducts",
      description:
        "Returns products whose available stock (onHand - reserved) is at or below reorder level for the current company.",
      parameters: {
        type: "object",
        properties: {
          warehouseCode: { type: "string", description: "Optional warehouse code filter." },
          limit: { type: "integer", minimum: 1, maximum: 15, default: 10 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getPendingOrders",
      description:
        "Returns pending orders (SUBMITTED, APPROVED, or PACKED). Financial filters and amounts are only honored for roles with financial access.",
      parameters: {
        type: "object",
        properties: {
          minAmountRupees: {
            type: "number",
            minimum: 0,
            description: "Optional minimum order value in INR rupees (converted server-side to paise).",
          },
          status: { type: "string", enum: ["SUBMITTED", "APPROVED", "PACKED"] },
          limit: { type: "integer", minimum: 1, maximum: 15, default: 10 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getTopSellingProducts",
      description: "Returns top selling products by units ordered over the requested day window.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "integer", minimum: 7, maximum: 365, default: 30 },
          limit: { type: "integer", minimum: 1, maximum: 15, default: 8 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getWarehouseStock",
      description:
        "Returns current onHand, reserved, and available stock across company warehouses, optionally filtered by warehouse code or product search.",
      parameters: {
        type: "object",
        properties: {
          warehouseCode: { type: "string" },
          search: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 15, default: 10 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getOrderSummary",
      description: "Returns aggregate order counts, pending count, low stock count, and (if permitted) order value.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "integer", minimum: 7, maximum: 365, default: 30 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getStockRunoutForecast",
      description:
        "Estimates how many days of stock remain for a product using available stock divided by average daily dispatched units over a period.",
      parameters: {
        type: "object",
        properties: {
          skuOrName: { type: "string", description: "Product SKU or name prefix." },
          periodDays: { type: "integer", minimum: 7, maximum: 180, default: 30 },
        },
        required: ["skuOrName"],
        additionalProperties: false,
      },
    },
  },
];

/**
 * Executes an explicitly allowlisted read-only tool scoped strictly to
 * `ctx.tenantId` and `ctx.role`. Never accepts arbitrary MongoDB queries or
 * financial leakage to unauthorized roles.
 */
export async function executeAssistantTool(
  ctx: AuthContext,
  toolName: string,
  rawArgs: unknown,
): Promise<unknown> {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const includeFinancials = canViewFinancials(ctx.role);

  switch (toolName) {
    case "getLowStockProducts": {
      const args = getLowStockArgsSchema.parse(rawArgs ?? {});
      const match: Record<string, unknown> = { tenantId: tenantOid };
      if (args.warehouseCode) {
        const wh = await Warehouse.findOne({
          tenantId: tenantOid,
          code: args.warehouseCode.toUpperCase(),
        })
          .select("_id")
          .lean();
        if (!wh) {
          return { items: [], message: `Warehouse "${args.warehouseCode}" not found.` };
        }
        match.warehouseId = wh._id;
      }

      const rows = await Inventory.aggregate([
        { $match: match },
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
              { $project: { sku: 1, name: 1, reorderLevel: 1 } },
            ],
            as: "product",
          },
        },
        { $unwind: "$product" },
        {
          $lookup: {
            from: "warehouses",
            let: { wid: "$warehouseId" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [{ $eq: ["$_id", "$$wid"] }, { $eq: ["$tenantId", tenantOid] }],
                  },
                },
              },
              { $project: { code: 1, name: 1 } },
            ],
            as: "warehouse",
          },
        },
        { $unwind: "$warehouse" },
        { $addFields: { available: { $subtract: ["$onHand", "$reserved"] } } },
        { $match: { $expr: { $lte: ["$available", "$product.reorderLevel"] } } },
        { $sort: { available: 1, _id: 1 } },
        { $limit: args.limit },
        {
          $project: {
            _id: 0,
            sku: "$product.sku",
            productName: "$product.name",
            warehouseCode: "$warehouse.code",
            onHand: 1,
            reserved: 1,
            available: 1,
            reorderLevel: "$product.reorderLevel",
          },
        },
      ]);

      return { items: rows, count: rows.length };
    }

    case "getPendingOrders": {
      const args = getPendingOrdersArgsSchema.parse(rawArgs ?? {});
      if (args.minAmountRupees !== undefined && !includeFinancials) {
        return {
          error: "Financial value filtering is restricted for your role (WAREHOUSE).",
          allowed: false,
        };
      }

      const filter: Record<string, unknown> = {
        tenantId: tenantOid,
        status: args.status ? args.status : { $in: [...PENDING_ORDER_STATUSES] },
      };

      if (includeFinancials && args.minAmountRupees !== undefined) {
        const minPaise = Math.round(args.minAmountRupees * 100);
        filter.totalAmount = { $gt: minPaise };
      }

      const projection = includeFinancials
        ? "orderNumber status totalAmount createdAt items"
        : "orderNumber status createdAt items";

      const orders = await Order.find(filter)
        .select(projection)
        .sort({ createdAt: -1, _id: -1 })
        .limit(args.limit)
        .lean();

      return {
        count: orders.length,
        items: orders.map((o) => ({
          orderNumber: o.orderNumber,
          status: o.status,
          itemCount: o.items.length,
          totalUnits: o.items.reduce((sum, i) => sum + i.quantity, 0),
          createdAt: o.createdAt.toISOString(),
          ...(includeFinancials
            ? { totalAmountRupees: Number((o.totalAmount / 100).toFixed(2)) }
            : {}),
        })),
      };
    }

    case "getTopSellingProducts": {
      const args = getTopSellingArgsSchema.parse(rawArgs ?? {});
      const range = args.days <= 7 ? "7d" : args.days >= 90 ? "90d" : "30d";
      const rows = await getTopProducts(ctx, { range, limit: args.limit });
      return {
        windowDays: range,
        items: rows.map((r) => ({
          sku: r.sku,
          productName: r.productName,
          unitsSold: r.unitsSold,
          ...(includeFinancials && r.revenuePaise !== undefined
            ? { revenueRupees: Number((r.revenuePaise / 100).toFixed(2)) }
            : {}),
        })),
      };
    }

    case "getWarehouseStock": {
      const args = getWarehouseStockArgsSchema.parse(rawArgs ?? {});
      const match: Record<string, unknown> = { tenantId: tenantOid };
      if (args.warehouseCode) {
        const wh = await Warehouse.findOne({
          tenantId: tenantOid,
          code: args.warehouseCode.toUpperCase(),
        })
          .select("_id")
          .lean();
        if (!wh) {
          return { items: [], message: `Warehouse "${args.warehouseCode}" not found.` };
        }
        match.warehouseId = wh._id;
      }

      const pipeline: mongoose.PipelineStage[] = [
        { $match: match },
        {
          $lookup: {
            from: "products",
            let: { pid: "$productId" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [{ $eq: ["$_id", "$$pid"] }, { $eq: ["$tenantId", tenantOid] }],
                  },
                },
              },
              { $project: { sku: 1, name: 1, nameNormalized: 1, reorderLevel: 1 } },
            ],
            as: "product",
          },
        },
        { $unwind: "$product" },
        {
          $lookup: {
            from: "warehouses",
            let: { wid: "$warehouseId" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [{ $eq: ["$_id", "$$wid"] }, { $eq: ["$tenantId", tenantOid] }],
                  },
                },
              },
              { $project: { code: 1, name: 1 } },
            ],
            as: "warehouse",
          },
        },
        { $unwind: "$warehouse" },
      ];

      if (args.search) {
        pipeline.push({
          $match: {
            $or: [
              { "product.nameNormalized": { $regex: escapePrefixRegex(args.search) } },
              { "product.sku": { $regex: escapePrefixRegex(args.search.toUpperCase()), $options: "i" } },
            ],
          },
        });
      }

      pipeline.push(
        { $addFields: { available: { $subtract: ["$onHand", "$reserved"] } } },
        { $sort: { available: -1, _id: 1 } },
        { $limit: args.limit },
        {
          $project: {
            _id: 0,
            sku: "$product.sku",
            productName: "$product.name",
            warehouseCode: "$warehouse.code",
            onHand: 1,
            reserved: 1,
            available: 1,
            reorderLevel: "$product.reorderLevel",
          },
        },
      );

      const items = await Inventory.aggregate(pipeline);
      return { count: items.length, items };
    }

    case "getOrderSummary": {
      const args = getOrderSummaryArgsSchema.parse(rawArgs ?? {});
      const range = args.days <= 7 ? "7d" : args.days >= 90 ? "90d" : "30d";
      const summary = await getDashboardSummary(ctx, range);
      return {
        windowDays: summary.range.days,
        totalOrders: summary.totalOrders,
        dispatchedOrders: summary.dispatchedOrders,
        pendingOrders: summary.pendingOrders,
        lowStockCount: summary.lowStockCount,
        totalOnHandUnits: summary.totalOnHandUnits,
        totalReservedUnits: summary.totalReservedUnits,
        totalAvailableUnits: summary.totalAvailableUnits,
        ...(includeFinancials && summary.orderValuePaise !== undefined
          ? { orderValueRupees: Number((summary.orderValuePaise / 100).toFixed(2)) }
          : {}),
      };
    }

    case "getStockRunoutForecast": {
      const args = getStockRunoutArgsSchema.parse(rawArgs ?? {});
      const prefix = escapePrefixRegex(args.skuOrName);
      const product = await Product.findOne({
        tenantId: tenantOid,
        $or: [
          { sku: { $regex: escapePrefixRegex(args.skuOrName.toUpperCase()), $options: "i" } },
          { nameNormalized: { $regex: prefix } },
        ],
      })
        .select("_id sku name reorderLevel")
        .lean();

      if (!product) {
        return { found: false, message: `No product matching "${args.skuOrName}" was found.` };
      }

      const periodStart = new Date(Date.now() - args.periodDays * 24 * 60 * 60 * 1000);
      const [invAgg, dispatchedAgg] = await Promise.all([
        Inventory.aggregate<{ onHand: number; reserved: number }>([
          { $match: { tenantId: tenantOid, productId: product._id } },
          {
            $group: {
              _id: null,
              onHand: { $sum: "$onHand" },
              reserved: { $sum: "$reserved" },
            },
          },
        ]),
        StockMovement.aggregate<{ totalDispatched: number }>([
          {
            $match: {
              tenantId: tenantOid,
              productId: product._id,
              action: "DISPATCH",
              createdAt: { $gte: periodStart },
            },
          },
          {
            $group: {
              _id: null,
              totalDispatched: { $sum: "$quantity" },
            },
          },
        ]),
      ]);

      const onHand = invAgg[0]?.onHand ?? 0;
      const reserved = invAgg[0]?.reserved ?? 0;
      const forecast = calculateStockRunoutForecast({
        availableUnits: onHand - reserved,
        dispatchedUnitsInPeriod: dispatchedAgg[0]?.totalDispatched ?? 0,
        periodDays: args.periodDays,
      });

      return {
        found: true,
        sku: product.sku,
        productName: product.name,
        onHand,
        reserved,
        ...forecast,
      };
    }

    default:
      throw new Error(`Unknown or disallowed tool: ${toolName}`);
  }
}
