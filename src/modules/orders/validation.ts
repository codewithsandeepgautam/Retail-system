import { z } from "zod";
import { objectIdSchema, paginationSchema, positiveSafeIntSchema } from "@/lib/validation";
import { ORDER_STATUSES } from "@/types/domain";

export const orderItemInputSchema = z.object({
  productId: objectIdSchema,
  quantity: positiveSafeIntSchema,
});

export const createOrderSchema = z.object({
  customerId: objectIdSchema,
  warehouseId: objectIdSchema,
  items: z
    .array(orderItemInputSchema)
    .min(1, "Order must contain at least one product")
    .max(50, "Order cannot exceed 50 line items"),
  notes: z.string().trim().max(500).default(""),
});

export const updateOrderDraftSchema = z
  .object({
    customerId: objectIdSchema.optional(),
    warehouseId: objectIdSchema.optional(),
    items: z
      .array(orderItemInputSchema)
      .min(1, "Order must contain at least one product")
      .max(50, "Order cannot exceed 50 line items")
      .optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const orderActionBodySchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const listOrdersQuerySchema = paginationSchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  customerId: objectIdSchema.optional(),
  warehouseId: objectIdSchema.optional(),
  search: z.string().trim().max(60).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
});
