import { z } from "zod";
import { objectIdSchema, paginationSchema, positiveSafeIntSchema } from "@/lib/validation";

export const createWarehouseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Warehouse code is required")
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Warehouse name is required").max(120),
  address: z.string().trim().min(4, "Address is required").max(300),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
});

export const listInventoryQuerySchema = paginationSchema.extend({
  warehouseId: objectIdSchema.optional(),
  productId: objectIdSchema.optional(),
  category: z.string().trim().max(80).optional(),
  search: z.string().trim().max(80).optional(),
  lowStockOnly: z.enum(["true", "false"]).optional(),
  sortBy: z.enum(["productName", "sku", "onHand", "reserved", "available"]).default("productName"),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
});

export const listStockHistoryQuerySchema = paginationSchema.extend({
  warehouseId: objectIdSchema.optional(),
  productId: objectIdSchema.optional(),
  orderId: objectIdSchema.optional(),
  action: z
    .enum(["RESERVE", "RELEASE", "DISPATCH", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "INITIAL_STOCK"])
    .optional(),
});

export const adjustStockSchema = z.object({
  warehouseId: objectIdSchema,
  productId: objectIdSchema,
  direction: z.enum(["IN", "OUT"]),
  quantity: positiveSafeIntSchema,
  reason: z
    .string()
    .trim()
    .min(4, "Please provide a clear reason (at least 4 characters)")
    .max(300),
});
