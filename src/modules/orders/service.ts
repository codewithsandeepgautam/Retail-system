import crypto from "node:crypto";
import mongoose, { type ClientSession } from "mongoose";
import { connectDB, withTransaction } from "@/lib/db";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { calculateOrderTotalPaise } from "@/lib/money";
import {
  assertPermission,
  canViewFinancials,
  ORDER_ACTION_PERMISSION,
} from "@/lib/permissions";
import {
  computeRequestFingerprint,
  escapePrefixRegex,
  getPaginationMeta,
} from "@/lib/validation";
import { Customer } from "@/modules/customers/model";
import { Inventory } from "@/modules/inventory/inventory.model";
import { StockMovement } from "@/modules/inventory/stock-movement.model";
import { Warehouse } from "@/modules/inventory/warehouse.model";
import { IdempotencyKey } from "@/modules/orders/idempotency.model";
import { OrderEvent } from "@/modules/orders/order-event.model";
import { Order, type OrderDoc } from "@/modules/orders/order.model";
import { validateTransition } from "@/modules/orders/state-machine";
import { Product } from "@/modules/products/model";
import { User } from "@/modules/users/model";
import type { AuthContext, OrderAction, OrderStatus } from "@/types/domain";

export interface SerializedOrderItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice?: number;
}

export interface SerializedOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseName?: string;
  items: SerializedOrderItem[];
  totalAmount?: number;
  status: OrderStatus;
  version: number;
  notes: string;
  lastActionReason: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

function serializeOrder(
  doc: OrderDoc,
  includeFinancials: boolean,
  extras?: { customerName?: string; warehouseCode?: string; warehouseName?: string },
): SerializedOrder {
  return {
    id: doc._id.toString(),
    orderNumber: doc.orderNumber,
    customerId: doc.customerId.toString(),
    ...(extras?.customerName ? { customerName: extras.customerName } : {}),
    warehouseId: doc.warehouseId.toString(),
    ...(extras?.warehouseCode ? { warehouseCode: extras.warehouseCode } : {}),
    ...(extras?.warehouseName ? { warehouseName: extras.warehouseName } : {}),
    items: doc.items.map((item) => ({
      productId: item.productId.toString(),
      sku: item.sku,
      productName: item.productName,
      quantity: item.quantity,
      ...(includeFinancials ? { unitPrice: item.unitPrice } : {}),
    })),
    ...(includeFinancials ? { totalAmount: doc.totalAmount } : {}),
    status: doc.status,
    version: doc.version,
    notes: doc.notes,
    lastActionReason: doc.lastActionReason,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

const ACTION_PAST_TENSE: Record<OrderAction, string> = {
  submit: "Order submitted for approval",
  approve: "Order approved and stock reserved",
  reject: "Order rejected",
  pack: "Order packed and ready for dispatch",
  dispatch: "Order dispatched and stock deducted",
  deliver: "Order delivered to retail store",
  cancel: "Order cancelled and reservation released",
};

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randPart}`;
}

/**
 * Validates item list for duplicate products and builds authoritative price
 * snapshots from tenant-scoped active products.
 */
async function buildOrderItemsSnapshot(
  tenantOid: mongoose.Types.ObjectId,
  rawItems: ReadonlyArray<{ productId: string; quantity: number }>,
  session?: ClientSession,
) {
  const seen = new Set<string>();
  for (const item of rawItems) {
    if (seen.has(item.productId)) {
      throw badRequest(
        "Duplicate product in order line items. Combine quantities into a single line.",
        { productId: item.productId },
        "DUPLICATE_ORDER_PRODUCT",
      );
    }
    seen.add(item.productId);
  }

  const productOids = rawItems.map((i) => new mongoose.Types.ObjectId(i.productId));
  const query = Product.find({
    tenantId: tenantOid,
    _id: { $in: productOids },
    active: true,
  });
  if (session) query.session(session);
  const products = await query.lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const items = rawItems.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw notFound(`Product ${item.productId} not found or inactive in this workspace`);
    }
    return {
      productId: product._id,
      sku: product.sku,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: product.unitPrice,
    };
  });

  const totalAmount = calculateOrderTotalPaise(
    items.map((i) => ({ unitPricePaise: i.unitPrice, quantity: i.quantity })),
  );

  return { items, totalAmount };
}

export async function listOrders(
  ctx: AuthContext,
  query: {
    page: number;
    limit: number;
    status?: OrderStatus;
    customerId?: string;
    warehouseId?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  },
) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const filter: Record<string, unknown> = { tenantId: tenantOid };

  if (query.status) filter.status = query.status;
  if (query.customerId) filter.customerId = new mongoose.Types.ObjectId(query.customerId);
  if (query.warehouseId) filter.warehouseId = new mongoose.Types.ObjectId(query.warehouseId);
  if (query.search) {
    filter.orderNumber = {
      $regex: escapePrefixRegex(query.search.toUpperCase()),
      $options: "i",
    };
  }
  if (query.dateFrom || query.dateTo) {
    const createdAt: Record<string, Date> = {};
    if (query.dateFrom) {
      const d = new Date(query.dateFrom);
      if (!Number.isNaN(d.getTime())) createdAt.$gte = d;
    }
    if (query.dateTo) {
      const d = new Date(query.dateTo);
      if (!Number.isNaN(d.getTime())) createdAt.$lte = d;
    }
    if (Object.keys(createdAt).length > 0) filter.createdAt = createdAt;
  }

  const includeFinancials = canViewFinancials(ctx.role);
  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  const customerIds = [...new Set(docs.map((d) => d.customerId.toString()))];
  const warehouseIds = [...new Set(docs.map((d) => d.warehouseId.toString()))];

  const [customers, warehouses] = await Promise.all([
    Customer.find({ tenantId: tenantOid, _id: { $in: customerIds } })
      .select("name")
      .lean(),
    Warehouse.find({ tenantId: tenantOid, _id: { $in: warehouseIds } })
      .select("code name")
      .lean(),
  ]);

  const customerMap = new Map(customers.map((c) => [c._id.toString(), c.name]));
  const warehouseMap = new Map(warehouses.map((w) => [w._id.toString(), w]));

  return {
    items: docs.map((d) => {
      const wh = warehouseMap.get(d.warehouseId.toString());
      return serializeOrder(d as OrderDoc, includeFinancials, {
        customerName: customerMap.get(d.customerId.toString()),
        warehouseCode: wh?.code,
        warehouseName: wh?.name,
      });
    }),
    meta: getPaginationMeta(query.page, query.limit, total),
  };
}

export async function getOrderById(ctx: AuthContext, orderId: string): Promise<SerializedOrder> {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const doc = await Order.findOne({
    _id: new mongoose.Types.ObjectId(orderId),
    tenantId: tenantOid,
  }).lean();

  if (!doc) {
    throw notFound("Order not found");
  }

  const [customer, warehouse] = await Promise.all([
    Customer.findOne({ _id: doc.customerId, tenantId: tenantOid }).select("name").lean(),
    Warehouse.findOne({ _id: doc.warehouseId, tenantId: tenantOid }).select("code name").lean(),
  ]);

  return serializeOrder(doc as OrderDoc, canViewFinancials(ctx.role), {
    customerName: customer?.name,
    warehouseCode: warehouse?.code,
    warehouseName: warehouse?.name,
  });
}

export async function getOrderTimeline(ctx: AuthContext, orderId: string) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const orderOid = new mongoose.Types.ObjectId(orderId);

  const orderExists = await Order.findOne({ _id: orderOid, tenantId: tenantOid })
    .select("_id")
    .lean();
  if (!orderExists) {
    throw notFound("Order not found");
  }

  const events = await OrderEvent.find({ tenantId: tenantOid, orderId: orderOid })
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  const actorIds = [...new Set(events.map((e) => e.actorId.toString()))];
  const actors = await User.find({ tenantId: tenantOid, _id: { $in: actorIds } })
    .select("name role")
    .lean();
  const actorMap = new Map(actors.map((a) => [a._id.toString(), a]));

  return events.map((e) => {
    const actor = actorMap.get(e.actorId.toString());
    return {
      id: e._id.toString(),
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorName: actor?.name ?? "Unknown",
      actorRole: actor?.role ?? "",
      reason: e.reason,
      createdAt: e.createdAt.toISOString(),
    };
  });
}

export async function createOrderDraft(
  ctx: AuthContext,
  input: {
    customerId: string;
    warehouseId: string;
    items: Array<{ productId: string; quantity: number }>;
    notes: string;
  },
): Promise<SerializedOrder> {
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const customerOid = new mongoose.Types.ObjectId(input.customerId);
  const warehouseOid = new mongoose.Types.ObjectId(input.warehouseId);
  const actorOid = new mongoose.Types.ObjectId(ctx.userId);

  return withTransaction(async (session) => {
    const customer = await Customer.findOne({ _id: customerOid, tenantId: tenantOid, active: true })
      .session(session)
      .lean();
    if (!customer) throw notFound("Customer not found");

    const warehouse = await Warehouse.findOne({ _id: warehouseOid, tenantId: tenantOid, active: true })
      .session(session)
      .lean();
    if (!warehouse) throw notFound("Warehouse not found");

    const { items, totalAmount } = await buildOrderItemsSnapshot(tenantOid, input.items, session);

    const [created] = await Order.create(
      [
        {
          tenantId: tenantOid,
          orderNumber: generateOrderNumber(),
          customerId: customerOid,
          warehouseId: warehouseOid,
          items,
          totalAmount,
          status: "DRAFT",
          version: 1,
          createdBy: actorOid,
          notes: input.notes,
        },
      ],
      { session },
    );

    if (!created) {
      throw new Error("Failed to create order draft");
    }

    await OrderEvent.create(
      [
        {
          tenantId: tenantOid,
          orderId: created._id,
          fromStatus: null,
          toStatus: "DRAFT",
          actorId: actorOid,
          reason: "Draft created",
        },
      ],
      { session },
    );

    return serializeOrder(created.toObject() as OrderDoc, canViewFinancials(ctx.role), {
      customerName: customer.name,
      warehouseCode: warehouse.code,
      warehouseName: warehouse.name,
    });
  });
}

export async function updateOrderDraft(
  ctx: AuthContext,
  orderId: string,
  input: {
    customerId?: string;
    warehouseId?: string;
    items?: Array<{ productId: string; quantity: number }>;
    notes?: string;
  },
): Promise<SerializedOrder> {
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const orderOid = new mongoose.Types.ObjectId(orderId);

  return withTransaction(async (session) => {
    const existing = await Order.findOne({ _id: orderOid, tenantId: tenantOid })
      .session(session)
      .lean();
    if (!existing) throw notFound("Order not found");
    if (existing.status !== "DRAFT") {
      throw conflict(
        "Only DRAFT orders can be modified. Items and warehouse cannot change after submission.",
        { status: existing.status },
        "ORDER_NOT_EDITABLE",
      );
    }

    const updates: Record<string, unknown> = {};
    if (input.customerId) {
      const customer = await Customer.findOne({
        _id: new mongoose.Types.ObjectId(input.customerId),
        tenantId: tenantOid,
        active: true,
      })
        .session(session)
        .lean();
      if (!customer) throw notFound("Customer not found");
      updates.customerId = customer._id;
    }

    if (input.warehouseId) {
      const warehouse = await Warehouse.findOne({
        _id: new mongoose.Types.ObjectId(input.warehouseId),
        tenantId: tenantOid,
        active: true,
      })
        .session(session)
        .lean();
      if (!warehouse) throw notFound("Warehouse not found");
      updates.warehouseId = warehouse._id;
    }

    if (input.items) {
      const snapshot = await buildOrderItemsSnapshot(tenantOid, input.items, session);
      updates.items = snapshot.items;
      updates.totalAmount = snapshot.totalAmount;
    }

    if (input.notes !== undefined) {
      updates.notes = input.notes;
    }

    const updated = await Order.findOneAndUpdate(
      { _id: orderOid, tenantId: tenantOid, status: "DRAFT" },
      { $set: updates, $inc: { version: 1 } },
      { session, new: true },
    ).lean();

    if (!updated) {
      throw conflict("Order status changed concurrently and can no longer be edited");
    }

    return serializeOrder(updated as OrderDoc, canViewFinancials(ctx.role));
  });
}

function getMongoErrorCode(error: unknown): number | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

export interface OrderActionResult {
  order: SerializedOrder;
  replayed: boolean;
}

/**
 * Executes any order lifecycle transition inside a single MongoDB replica-set
 * transaction with:
 * 1. Role check (403) before any state mutation.
 * 2. Idempotency-Key claim + request fingerprint verification (409 mismatch / replay).
 * 3. Conditional order state claim on tenantId + _id + expected status.
 * 4. Deterministic sequential conditional Inventory updates ($expr / $inc).
 * 5. Append-only StockMovement and OrderEvent audit records.
 * 6. Idempotency outcome persisted inside the exact same transaction.
 */
export async function transitionOrder(
  ctx: AuthContext,
  params: {
    orderId: string;
    action: OrderAction;
    idempotencyKey: string;
    reason?: string;
  },
): Promise<OrderActionResult> {
  // Check role upfront so unauthorized callers always receive 403 before touching idempotency keys.
  assertPermission(ctx.role, ORDER_ACTION_PERMISSION[params.action]);

  const reason = params.reason?.trim() ?? "";
  if ((params.action === "reject" || params.action === "cancel") && reason.length < 3) {
    throw badRequest(`A reason is required to ${params.action} an order`);
  }

  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const userOid = new mongoose.Types.ObjectId(ctx.userId);
  const orderOid = new mongoose.Types.ObjectId(params.orderId);
  const fingerprint = computeRequestFingerprint({
    method: "POST",
    action: params.action,
    targetId: params.orderId,
    payload: { reason },
  });

  try {
    return await withTransaction(async (session) => {
      const existingKey = await IdempotencyKey.findOne({
        tenantId: tenantOid,
        userId: userOid,
        key: params.idempotencyKey,
      })
        .session(session)
        .lean();

      if (existingKey) {
        if (existingKey.fingerprint !== fingerprint) {
          throw conflict(
            "This Idempotency-Key was already used for a different request payload.",
            undefined,
            "IDEMPOTENCY_KEY_MISMATCH",
          );
        }
        if (existingKey.status === "COMPLETED" && existingKey.responseBody) {
          return {
            order: existingKey.responseBody as SerializedOrder,
            replayed: true,
          };
        }
        throw conflict(
          "A request with this Idempotency-Key is already in progress. Please retry.",
          undefined,
          "IDEMPOTENCY_IN_PROGRESS",
        );
      }

      const [keyRecord] = await IdempotencyKey.create(
        [
          {
            tenantId: tenantOid,
            userId: userOid,
            key: params.idempotencyKey,
            fingerprint,
            status: "PROCESSING",
          },
        ],
        { session },
      );

      if (!keyRecord) {
        throw new Error("Failed to claim idempotency key");
      }

      const order = await Order.findOne({ _id: orderOid, tenantId: tenantOid })
        .session(session)
        .lean();
      if (!order) {
        throw notFound("Order not found");
      }

      const transition = validateTransition(order.status, params.action, ctx.role);

      if (params.action === "submit") {
        const customer = await Customer.findOne({
          _id: order.customerId,
          tenantId: tenantOid,
          active: true,
        })
          .session(session)
          .select("_id")
          .lean();
        if (!customer) throw notFound("Order customer is no longer active");

        const warehouse = await Warehouse.findOne({
          _id: order.warehouseId,
          tenantId: tenantOid,
          active: true,
        })
          .session(session)
          .select("_id")
          .lean();
        if (!warehouse) throw notFound("Order warehouse is no longer active");

        const recomputedTotal = calculateOrderTotalPaise(
          order.items.map((item) => ({
            unitPricePaise: item.unitPrice,
            quantity: item.quantity,
          })),
        );
        if (recomputedTotal !== order.totalAmount) {
          throw conflict("Order total mismatch; please edit and save the draft again");
        }
      }

      const claimedOrder = await Order.findOneAndUpdate(
        {
          _id: orderOid,
          tenantId: tenantOid,
          status: order.status,
        },
        {
          $set: {
            status: transition.toStatus,
            lastActionReason: reason,
          },
          $inc: { version: 1 },
        },
        { session, new: true },
      ).lean();

      if (!claimedOrder) {
        throw conflict(
          "Order status changed concurrently. Refresh and try again.",
          undefined,
          "ORDER_STATE_CONFLICT",
        );
      }

      // Update inventory sequentially in deterministic productId order to avoid
      // cross-transaction lock ordering inversions. Never use Promise.all here.
      if (transition.stockEffect !== "NONE") {
        const sortedItems = [...claimedOrder.items].sort((a, b) =>
          a.productId.toString().localeCompare(b.productId.toString()),
        );

        for (const item of sortedItems) {
          let updatedInventory;
          let deltaOnHand = 0;
          let deltaReserved = 0;

          if (transition.stockEffect === "RESERVE") {
            updatedInventory = await Inventory.findOneAndUpdate(
              {
                tenantId: tenantOid,
                warehouseId: claimedOrder.warehouseId,
                productId: item.productId,
                $expr: {
                  $gte: [{ $subtract: ["$onHand", "$reserved"] }, item.quantity],
                },
              },
              { $inc: { reserved: item.quantity } },
              { session, new: true },
            ).lean();
            deltaReserved = item.quantity;
          } else if (transition.stockEffect === "DISPATCH") {
            updatedInventory = await Inventory.findOneAndUpdate(
              {
                tenantId: tenantOid,
                warehouseId: claimedOrder.warehouseId,
                productId: item.productId,
                onHand: { $gte: item.quantity },
                reserved: { $gte: item.quantity },
              },
              { $inc: { onHand: -item.quantity, reserved: -item.quantity } },
              { session, new: true },
            ).lean();
            deltaOnHand = -item.quantity;
            deltaReserved = -item.quantity;
          } else {
            updatedInventory = await Inventory.findOneAndUpdate(
              {
                tenantId: tenantOid,
                warehouseId: claimedOrder.warehouseId,
                productId: item.productId,
                reserved: { $gte: item.quantity },
              },
              { $inc: { reserved: -item.quantity } },
              { session, new: true },
            ).lean();
            deltaReserved = -item.quantity;
          }

          if (!updatedInventory) {
            const currentInv = await Inventory.findOne({
              tenantId: tenantOid,
              warehouseId: claimedOrder.warehouseId,
              productId: item.productId,
            })
              .session(session)
              .lean();

            const onHand = currentInv?.onHand ?? 0;
            const reserved = currentInv?.reserved ?? 0;
            const available = onHand - reserved;
            const message =
              transition.stockEffect === "RESERVE"
                ? `Insufficient available stock for ${item.sku}: requested ${item.quantity}, available ${available}.`
                : `Insufficient ${transition.stockEffect === "DISPATCH" ? "reserved/on-hand" : "reserved"} stock for ${item.sku}: requested ${item.quantity}, onHand ${onHand}, reserved ${reserved}.`;

            throw conflict(
              message,
              {
                sku: item.sku,
                productId: item.productId.toString(),
                requested: item.quantity,
                onHand,
                reserved,
                available,
              },
              transition.stockEffect === "RESERVE"
                ? "INSUFFICIENT_STOCK"
                : "INVENTORY_INVARIANT_CONFLICT",
            );
          }

          await StockMovement.create(
            [
              {
                tenantId: tenantOid,
                inventoryId: updatedInventory._id,
                warehouseId: claimedOrder.warehouseId,
                productId: item.productId,
                orderId: claimedOrder._id,
                action: transition.stockEffect,
                quantity: item.quantity,
                deltaOnHand,
                deltaReserved,
                actorId: userOid,
                reason:
                  reason ||
                  `Order ${claimedOrder.orderNumber} ${params.action}`,
              },
            ],
            { session },
          );
        }
      }

      await OrderEvent.create(
        [
          {
            tenantId: tenantOid,
            orderId: claimedOrder._id,
            fromStatus: order.status,
            toStatus: transition.toStatus,
            actorId: userOid,
            reason: reason || ACTION_PAST_TENSE[params.action],
          },
        ],
        { session },
      );

      const serialized = serializeOrder(
        claimedOrder as OrderDoc,
        canViewFinancials(ctx.role),
      );

      await IdempotencyKey.updateOne(
        { _id: keyRecord._id },
        {
          $set: {
            status: "COMPLETED",
            responseStatus: 200,
            responseBody: serialized,
          },
        },
        { session },
      );

      return { order: serialized, replayed: false };
    });
  } catch (error) {
    // Handle concurrent duplicate-key race on IdempotencyKey unique index by
    // reading the committed outcome after rollback.
    if (getMongoErrorCode(error) === 11000) {
      await connectDB();
      const committed = await IdempotencyKey.findOne({
        tenantId: tenantOid,
        userId: userOid,
        key: params.idempotencyKey,
      }).lean();

      if (committed) {
        if (committed.fingerprint !== fingerprint) {
          throw conflict(
            "This Idempotency-Key was already used for a different request payload.",
            undefined,
            "IDEMPOTENCY_KEY_MISMATCH",
          );
        }
        if (committed.status === "COMPLETED" && committed.responseBody) {
          return {
            order: committed.responseBody as SerializedOrder,
            replayed: true,
          };
        }
      }
      throw conflict(
        "Duplicate concurrent request detected. Please retry in a moment.",
        undefined,
        "IDEMPOTENCY_IN_PROGRESS",
      );
    }
    throw error;
  }
}
