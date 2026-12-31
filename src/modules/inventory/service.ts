import mongoose, { type PipelineStage } from "mongoose";
import { connectDB, withTransaction } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { canViewFinancials } from "@/lib/permissions";
import { escapePrefixRegex, getPaginationMeta } from "@/lib/validation";
import { Inventory } from "@/modules/inventory/inventory.model";
import { StockMovement } from "@/modules/inventory/stock-movement.model";
import { Warehouse, type WarehouseDoc } from "@/modules/inventory/warehouse.model";
import { Product } from "@/modules/products/model";
import { User } from "@/modules/users/model";
import type { AuthContext } from "@/types/domain";

export interface SerializedWarehouse {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  active: boolean;
  createdAt: string;
}

function serializeWarehouse(doc: WarehouseDoc): SerializedWarehouse {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    address: doc.address,
    city: doc.city,
    state: doc.state,
    active: doc.active,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listWarehouses(ctx: AuthContext): Promise<SerializedWarehouse[]> {
  await connectDB();
  const docs = await Warehouse.find({
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
    active: true,
  })
    .sort({ code: 1 })
    .lean();
  return docs.map((d) => serializeWarehouse(d as WarehouseDoc));
}

export async function createWarehouse(
  ctx: AuthContext,
  input: {
    code: string;
    name: string;
    address: string;
    city: string;
    state: string;
  },
): Promise<SerializedWarehouse> {
  await connectDB();
  const tenantId = new mongoose.Types.ObjectId(ctx.tenantId);
  const existing = await Warehouse.findOne({ tenantId, code: input.code }).select("_id").lean();
  if (existing) {
    throw conflict(
      `Warehouse code "${input.code}" already exists`,
      undefined,
      "DUPLICATE_WAREHOUSE_CODE",
    );
  }
  const created = await Warehouse.create({
    tenantId,
    ...input,
    active: true,
  });
  return serializeWarehouse(created.toObject() as WarehouseDoc);
}

export async function listInventory(
  ctx: AuthContext,
  query: {
    page: number;
    limit: number;
    warehouseId?: string;
    productId?: string;
    category?: string;
    search?: string;
    lowStockOnly?: "true" | "false";
    sortBy: "productName" | "sku" | "onHand" | "reserved" | "available";
    sortDir: "asc" | "desc";
  },
) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const match: Record<string, unknown> = { tenantId: tenantOid };
  if (query.warehouseId) match.warehouseId = new mongoose.Types.ObjectId(query.warehouseId);
  if (query.productId) match.productId = new mongoose.Types.ObjectId(query.productId);

  const includeFinancials = canViewFinancials(ctx.role);
  const sortOrder = query.sortDir === "desc" ? -1 : 1;
  const sortFieldMap: Record<typeof query.sortBy, string> = {
    productName: "product.nameNormalized",
    sku: "product.sku",
    onHand: "onHand",
    reserved: "reserved",
    available: "available",
  };

  const pipeline: PipelineStage[] = [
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
          {
            $project: {
              sku: 1,
              name: 1,
              nameNormalized: 1,
              category: 1,
              reorderLevel: 1,
              unit: 1,
              active: 1,
              ...(includeFinancials ? { unitPrice: 1 } : {}),
            },
          },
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
    {
      $addFields: {
        available: { $subtract: ["$onHand", "$reserved"] },
      },
    },
    {
      $addFields: {
        isLowStock: { $lte: ["$available", "$product.reorderLevel"] },
      },
    },
  ];

  const postMatch: Record<string, unknown> = {};
  if (query.category) {
    postMatch["product.category"] = query.category;
  }
  if (query.lowStockOnly === "true") {
    postMatch.isLowStock = true;
  }
  if (query.search) {
    const prefix = escapePrefixRegex(query.search);
    postMatch.$or = [
      { "product.nameNormalized": { $regex: prefix } },
      { "product.sku": { $regex: escapePrefixRegex(query.search.toUpperCase()), $options: "i" } },
    ];
  }
  if (Object.keys(postMatch).length > 0) {
    pipeline.push({ $match: postMatch });
  }

  const skip = (query.page - 1) * query.limit;
  pipeline.push({
    $facet: {
      rows: [
        { $sort: { [sortFieldMap[query.sortBy]]: sortOrder, _id: 1 } },
        { $skip: skip },
        { $limit: query.limit },
        {
          $project: {
            _id: 1,
            onHand: 1,
            reserved: 1,
            available: 1,
            isLowStock: 1,
            updatedAt: 1,
            productId: "$product._id",
            sku: "$product.sku",
            productName: "$product.name",
            category: "$product.category",
            reorderLevel: "$product.reorderLevel",
            unit: "$product.unit",
            ...(includeFinancials ? { unitPrice: "$product.unitPrice" } : {}),
            warehouseId: "$warehouse._id",
            warehouseCode: "$warehouse.code",
            warehouseName: "$warehouse.name",
          },
        },
      ],
      count: [{ $count: "total" }],
    },
  });

  const [facet] = await Inventory.aggregate(pipeline);
  const rows = (facet?.rows ?? []) as Array<{
    _id: mongoose.Types.ObjectId;
    productId: mongoose.Types.ObjectId;
    warehouseId: mongoose.Types.ObjectId;
    sku: string;
    productName: string;
    category: string;
    reorderLevel: number;
    unit: string;
    unitPrice?: number;
    warehouseCode: string;
    warehouseName: string;
    onHand: number;
    reserved: number;
    available: number;
    isLowStock: boolean;
    updatedAt: Date;
  }>;
  const total = (facet?.count?.[0]?.total as number | undefined) ?? 0;

  return {
    items: rows.map((row) => ({
      id: row._id.toString(),
      productId: row.productId.toString(),
      warehouseId: row.warehouseId.toString(),
      sku: row.sku,
      productName: row.productName,
      category: row.category,
      reorderLevel: row.reorderLevel,
      unit: row.unit,
      ...(includeFinancials ? { unitPrice: row.unitPrice } : {}),
      warehouseCode: row.warehouseCode,
      warehouseName: row.warehouseName,
      onHand: row.onHand,
      reserved: row.reserved,
      available: row.available,
      isLowStock: row.isLowStock,
      updatedAt: row.updatedAt.toISOString(),
    })),
    meta: getPaginationMeta(query.page, query.limit, total),
  };
}

export async function adjustStock(
  ctx: AuthContext,
  input: {
    warehouseId: string;
    productId: string;
    direction: "IN" | "OUT";
    quantity: number;
    reason: string;
  },
) {
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const warehouseOid = new mongoose.Types.ObjectId(input.warehouseId);
  const productOid = new mongoose.Types.ObjectId(input.productId);
  const actorOid = new mongoose.Types.ObjectId(ctx.userId);

  return withTransaction(async (session) => {
    const warehouse = await Warehouse.findOne({ _id: warehouseOid, tenantId: tenantOid, active: true })
      .session(session)
      .lean();
    if (!warehouse) {
      throw notFound("Warehouse not found");
    }

    const product = await Product.findOne({ _id: productOid, tenantId: tenantOid })
      .session(session)
      .lean();
    if (!product) {
      throw notFound("Product not found");
    }

    let updated;
    if (input.direction === "IN") {
      updated = await Inventory.findOneAndUpdate(
        { tenantId: tenantOid, warehouseId: warehouseOid, productId: productOid },
        {
          $inc: { onHand: input.quantity },
          $setOnInsert: { reserved: 0 },
        },
        { session, upsert: true, new: true },
      ).lean();
    } else {
      // Conditional guard guarantees onHand can never drop below reserved.
      updated = await Inventory.findOneAndUpdate(
        {
          tenantId: tenantOid,
          warehouseId: warehouseOid,
          productId: productOid,
          $expr: {
            $gte: [{ $subtract: ["$onHand", "$reserved"] }, input.quantity],
          },
        },
        { $inc: { onHand: -input.quantity } },
        { session, new: true },
      ).lean();

      if (!updated) {
        const current = await Inventory.findOne({
          tenantId: tenantOid,
          warehouseId: warehouseOid,
          productId: productOid,
        })
          .session(session)
          .lean();
        if (!current) {
          throw notFound("No inventory record exists for this product in the selected warehouse");
        }
        const available = current.onHand - current.reserved;
        throw conflict(
          `Cannot remove ${input.quantity} units of ${product.sku}. Only ${available} available (${current.onHand} on hand, ${current.reserved} reserved).`,
          {
            sku: product.sku,
            requested: input.quantity,
            onHand: current.onHand,
            reserved: current.reserved,
            available,
          },
          "INSUFFICIENT_AVAILABLE_STOCK",
        );
      }
    }

    const deltaOnHand = input.direction === "IN" ? input.quantity : -input.quantity;
    await StockMovement.create(
      [
        {
          tenantId: tenantOid,
          inventoryId: updated._id,
          warehouseId: warehouseOid,
          productId: productOid,
          orderId: null,
          action: input.direction === "IN" ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
          quantity: input.quantity,
          deltaOnHand,
          deltaReserved: 0,
          actorId: actorOid,
          reason: input.reason,
        },
      ],
      { session },
    );

    return {
      id: updated._id.toString(),
      warehouseId: warehouseOid.toString(),
      productId: productOid.toString(),
      sku: product.sku,
      onHand: updated.onHand,
      reserved: updated.reserved,
      available: updated.onHand - updated.reserved,
      updatedAt: updated.updatedAt.toISOString(),
    };
  });
}

export async function listStockHistory(
  ctx: AuthContext,
  query: {
    page: number;
    limit: number;
    warehouseId?: string;
    productId?: string;
    orderId?: string;
    action?: string;
  },
) {
  await connectDB();
  const tenantOid = new mongoose.Types.ObjectId(ctx.tenantId);
  const filter: Record<string, unknown> = { tenantId: tenantOid };
  if (query.warehouseId) filter.warehouseId = new mongoose.Types.ObjectId(query.warehouseId);
  if (query.productId) filter.productId = new mongoose.Types.ObjectId(query.productId);
  if (query.orderId) filter.orderId = new mongoose.Types.ObjectId(query.orderId);
  if (query.action) filter.action = query.action;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);

  const productIds = [...new Set(docs.map((d) => d.productId.toString()))];
  const warehouseIds = [...new Set(docs.map((d) => d.warehouseId.toString()))];
  const actorIds = [...new Set(docs.map((d) => d.actorId.toString()))];

  const [products, warehouses, actors] = await Promise.all([
    Product.find({ tenantId: tenantOid, _id: { $in: productIds } })
      .select("sku name")
      .lean(),
    Warehouse.find({ tenantId: tenantOid, _id: { $in: warehouseIds } })
      .select("code name")
      .lean(),
    User.find({ tenantId: tenantOid, _id: { $in: actorIds } })
      .select("name role")
      .lean(),
  ]);

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const warehouseMap = new Map(warehouses.map((w) => [w._id.toString(), w]));
  const actorMap = new Map(actors.map((a) => [a._id.toString(), a]));

  return {
    items: docs.map((d) => {
      const product = productMap.get(d.productId.toString());
      const warehouse = warehouseMap.get(d.warehouseId.toString());
      const actor = actorMap.get(d.actorId.toString());
      return {
        id: d._id.toString(),
        warehouseId: d.warehouseId.toString(),
        warehouseCode: warehouse?.code ?? "",
        warehouseName: warehouse?.name ?? "",
        productId: d.productId.toString(),
        sku: product?.sku ?? "",
        productName: product?.name ?? "",
        orderId: d.orderId ? d.orderId.toString() : null,
        action: d.action,
        quantity: d.quantity,
        deltaOnHand: d.deltaOnHand,
        deltaReserved: d.deltaReserved,
        actorName: actor?.name ?? "Unknown",
        actorRole: actor?.role ?? "",
        reason: d.reason,
        createdAt: d.createdAt.toISOString(),
      };
    }),
    meta: getPaginationMeta(query.page, query.limit, total),
  };
}
