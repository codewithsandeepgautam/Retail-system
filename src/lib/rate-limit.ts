import { connectDB } from "@/lib/db";
import { tooManyRequests } from "@/lib/errors";
import { RateLimitBucket } from "@/lib/rate-limit.model";

export interface RateLimitOptions {
  namespace: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Atomic MongoDB-backed fixed-window rate limiter so limits hold across
 * multiple serverless instances.
 */
export async function consumeRateLimit(options: RateLimitOptions): Promise<{
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}> {
  await connectDB();
  const windowMs = options.windowSeconds * 1000;
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const resetAt = new Date(windowStart + windowMs);
  const key = `${options.namespace}:${options.identifier}:${windowStart}`;

  const bucket = await RateLimitBucket.findOneAndUpdate(
    { key },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date(resetAt.getTime() + 60_000) },
    },
    { upsert: true, new: true, lean: true },
  );

  const count = bucket?.count ?? 1;
  return {
    allowed: count <= options.limit,
    remaining: Math.max(0, options.limit - count),
    resetAt,
  };
}

export async function assertRateLimit(options: RateLimitOptions): Promise<void> {
  const result = await consumeRateLimit(options);
  if (!result.allowed) {
    throw tooManyRequests(
      `Too many requests. Limit resets at ${result.resetAt.toISOString()}.`,
    );
  }
}
