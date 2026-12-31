import { NextResponse } from "next/server";
import { z } from "zod";
import {
  parseJsonBody,
  requireAuth,
  requireIdempotencyKey,
  withRouteHandler,
} from "@/lib/api-handler";
import { notFound } from "@/lib/errors";
import { objectIdSchema } from "@/lib/validation";
import { transitionOrder } from "@/modules/orders/service";
import { orderActionBodySchema } from "@/modules/orders/validation";
import { ORDER_ACTIONS } from "@/types/domain";

export const runtime = "nodejs";

const actionSchema = z.enum(ORDER_ACTIONS);

export const POST = withRouteHandler(
  async (
    request: Request,
    context: { params: Promise<{ id: string; action: string }> },
  ) => {
    const ctx = await requireAuth();
    const { id, action: rawAction } = await context.params;
    const parsedAction = actionSchema.safeParse(rawAction);
    if (!parsedAction.success) {
      throw notFound(`Unknown order action "${rawAction}"`);
    }

    const orderId = objectIdSchema.parse(id);
    const idempotencyKey = requireIdempotencyKey(request);

    let rawBody: unknown = {};
    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > 0) {
      rawBody = await parseJsonBody<unknown>(request);
    }
    const { reason } = orderActionBodySchema.parse(rawBody);

    const result = await transitionOrder(ctx, {
      orderId,
      action: parsedAction.data,
      idempotencyKey,
      reason,
    });

    const response = NextResponse.json(
      { success: true, data: result.order },
      { status: 200 },
    );
    if (result.replayed) {
      response.headers.set("Idempotency-Replayed", "true");
    }
    return response;
  },
);
