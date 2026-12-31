import { z } from "zod";
import { paginationSchema } from "@/lib/validation";

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Store/customer name is required").max(140),
  contactName: z.string().trim().max(120).default(""),
  email: z
    .string()
    .trim()
    .email("Valid email is required")
    .max(180)
    .transform((v) => v.toLowerCase()),
  phone: z.string().trim().min(7, "Phone number is required").max(32),
  address: z.string().trim().min(4, "Address is required").max(300),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
  gstin: z
    .string()
    .trim()
    .max(20)
    .transform((v) => v.toUpperCase())
    .default(""),
});

export const listCustomersQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(80).optional(),
});
