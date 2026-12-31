import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { AppError, badRequest, unauthorized } from "@/lib/errors";
import { assertPermission, type Permission } from "@/lib/permissions";
import { Company } from "@/modules/tenants/model";
import { User } from "@/modules/users/model";
import type { ApiSuccess, AuthContext, PaginationMeta } from "@/types/domain";

export function ok<T>(data: T, meta?: PaginationMeta, status = 200) {
  const body: ApiSuccess<T> = meta ? { success: true, data, meta } : { success: true, data };
  return NextResponse.json(body, { status });
}

export function created<T>(data: T) {
  return ok(data, undefined, 201);
}

/**
 * Resolves and re-validates the authenticated user and company directly from
 * MongoDB so deactivated accounts, suspended tenants, or role changes take
 * effect immediately rather than waiting for JWT expiry.
 */
export async function requireAuth(): Promise<AuthContext> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || !mongoose.isValidObjectId(sessionUserId)) {
    throw unauthorized();
  }

  await connectDB();
  const user = await User.findById(sessionUserId)
    .select("tenantId name email role active")
    .lean();

  if (!user || !user.active) {
    throw unauthorized("Account is inactive or no longer exists");
  }

  const company = await Company.findOne({ _id: user.tenantId, status: "ACTIVE" })
    .select("name slug status")
    .lean();

  if (!company) {
    throw unauthorized("Company workspace is inactive");
  }

  return {
    userId: user._id.toString(),
    tenantId: company._id.toString(),
    tenantName: company.name,
    tenantSlug: company.slug,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const ctx = await requireAuth();
  assertPermission(ctx.role, permission);
  return ctx;
}

export async function parseJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw badRequest("Request body must be valid JSON");
  }
}

export function requireIdempotencyKey(request: Request): string {
  const raw = request.headers.get("Idempotency-Key")?.trim();
  if (!raw) {
    throw badRequest("Idempotency-Key header is required", undefined, "MISSING_IDEMPOTENCY_KEY");
  }
  if (raw.length < 8 || raw.length > 128) {
    throw badRequest(
      "Idempotency-Key must be between 8 and 128 characters",
      undefined,
      "INVALID_IDEMPOTENCY_KEY",
    );
  }
  return raw;
}

function getMongoErrorCode(error: unknown): number | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request data",
          details: error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof mongoose.Error.CastError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_ID",
          message: "Invalid identifier format",
        },
      },
      { status: 400 },
    );
  }

  const mongoCode = getMongoErrorCode(error);
  if (mongoCode === 11000) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DUPLICATE_RESOURCE",
          message: "A record with the same unique key already exists",
        },
      },
      { status: 409 },
    );
  }

  console.error("[API Error]", error);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred",
      },
    },
    { status: 500 },
  );
}

export function withRouteHandler<T extends unknown[]>(
  handler: (...args: T) => Promise<Response>,
) {
  return async (...args: T): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      return handleRouteError(error);
    }
  };
}
