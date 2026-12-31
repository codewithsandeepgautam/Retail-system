import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { canViewFinancials } from "@/lib/permissions";
import { escapePrefixRegex, getPaginationMeta, normalizeSearchText } from "@/lib/validation";
import { Product, type ProductDoc } from "@/modules/products/model";
import type { AuthContext } from "@/types/domain";

export interface SerializedProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitPrice?: number;
  reorderLevel: number;
  unit: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function serializeProduct(doc: ProductDoc, includeFinancials: boolean): SerializedProduct {
  const base: SerializedProduct = {
    id: doc._id.toString(),
    sku: doc.sku,
    name: doc.name,
    category: doc.category,
    reorderLevel: doc.reorderLevel,
    unit: doc.unit,
    active: doc.active,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
  if (includeFinancials) {
    base.unitPrice = doc.unitPrice;
  }
  return base;
}

export async function listProducts(
  ctx: AuthContext,
  query: {
    page: number;
    limit: number;
    search?: string;
    category?: string;
    active?: "true" | "false";
  },
) {
  await connectDB();
  const filter: Record<string, unknown> = {
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
  };

  if (query.category) {
    filter.category = query.category;
  }
  if (query.active === "true") filter.active = true;
  if (query.active === "false") filter.active = false;
  if (query.search) {
    const prefix = escapePrefixRegex(query.search);
    filter.$or = [
      { nameNormalized: { $regex: prefix } },
      { sku: { $regex: escapePrefixRegex(query.search.toUpperCase()).replace("^", "^"), $options: "i" } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const includeFinancials = canViewFinancials(ctx.role);
  const projection = includeFinancials ? undefined : { unitPrice: 0 };

  const [docs, total] = await Promise.all([
    Product.find(filter, projection)
      .sort({ nameNormalized: 1, _id: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    items: docs.map((d) => serializeProduct(d as ProductDoc, includeFinancials)),
    meta: getPaginationMeta(query.page, query.limit, total),
  };
}

export async function getProductCategories(ctx: AuthContext): Promise<string[]> {
  await connectDB();
  const categories = await Product.distinct("category", {
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
  });
  return categories.sort((a, b) => a.localeCompare(b));
}

export async function getProductById(ctx: AuthContext, id: string): Promise<SerializedProduct> {
  await connectDB();
  const doc = await Product.findOne({
    _id: new mongoose.Types.ObjectId(id),
    tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
  }).lean();

  if (!doc) {
    throw notFound("Product not found");
  }
  return serializeProduct(doc as ProductDoc, canViewFinancials(ctx.role));
}

export async function createProduct(
  ctx: AuthContext,
  input: {
    sku: string;
    name: string;
    category: string;
    unitPrice: number;
    reorderLevel: number;
    unit: string;
    active: boolean;
  },
): Promise<SerializedProduct> {
  await connectDB();
  const tenantId = new mongoose.Types.ObjectId(ctx.tenantId);

  const existing = await Product.findOne({ tenantId, sku: input.sku }).select("_id").lean();
  if (existing) {
    throw conflict(`A product with SKU "${input.sku}" already exists`, undefined, "DUPLICATE_SKU");
  }

  const created = await Product.create({
    tenantId,
    sku: input.sku,
    name: input.name,
    nameNormalized: normalizeSearchText(input.name),
    category: input.category,
    unitPrice: input.unitPrice,
    reorderLevel: input.reorderLevel,
    unit: input.unit,
    active: input.active,
  });

  return serializeProduct(created.toObject() as ProductDoc, canViewFinancials(ctx.role));
}

export async function updateProduct(
  ctx: AuthContext,
  id: string,
  input: {
    name?: string;
    category?: string;
    unitPrice?: number;
    reorderLevel?: number;
    unit?: string;
    active?: boolean;
  },
): Promise<SerializedProduct> {
  await connectDB();
  const update: Record<string, unknown> = { ...input };
  if (input.name !== undefined) {
    update.nameNormalized = normalizeSearchText(input.name);
  }

  const doc = await Product.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(id),
      tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
    },
    { $set: update },
    { new: true, runValidators: true },
  ).lean();

  if (!doc) {
    throw notFound("Product not found");
  }
  return serializeProduct(doc as ProductDoc, canViewFinancials(ctx.role));
}
