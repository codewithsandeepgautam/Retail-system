import crypto from "node:crypto";
import { z } from "zod";

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, "Invalid identifier format");

export const positiveSafeIntSchema = z
  .number()
  .int("Must be a whole number")
  .safe("Value out of safe range")
  .positive("Must be greater than zero");

export const nonNegativeSafeIntSchema = z
  .number()
  .int("Must be a whole number")
  .safe("Value out of safe range")
  .min(0, "Cannot be negative");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function escapePrefixRegex(value: string): string {
  const cleaned = normalizeSearchText(value).slice(0, 80);
  const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return `^${escaped}`;
}

export function parsePagination(searchParams: URLSearchParams) {
  return paginationSchema.parse({
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });
}

export function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    const result: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      result[k] = canonicalizeValue(v);
    }
    return result;
  }
  return value;
}

export function computeRequestFingerprint(params: {
  method: string;
  action: string;
  targetId: string;
  payload: unknown;
}): string {
  const canonical = JSON.stringify({
    method: params.method.toUpperCase(),
    action: params.action,
    targetId: params.targetId,
    payload: canonicalizeValue(params.payload ?? {}),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function getPaginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
