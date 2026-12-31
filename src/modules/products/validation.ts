import { z } from "zod";
import { nonNegativeSafeIntSchema, paginationSchema } from "@/lib/validation";

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, "SKU must be at least 2 characters")
    .max(48)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Product name is required").max(160),
  category: z.string().trim().min(2, "Category is required").max(80),
  unitPrice: nonNegativeSafeIntSchema,
  reorderLevel: nonNegativeSafeIntSchema.default(10),
  unit: z.string().trim().min(1).max(24).default("pcs"),
  active: z.boolean().default(true),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    unitPrice: nonNegativeSafeIntSchema.optional(),
    reorderLevel: nonNegativeSafeIntSchema.optional(),
    unit: z.string().trim().min(1).max(24).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const listProductsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  active: z.enum(["true", "false"]).optional(),
});
