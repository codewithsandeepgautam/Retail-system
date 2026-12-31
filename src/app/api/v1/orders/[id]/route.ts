import {
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { objectIdSchema } from "@/lib/validation";
import { getOrderById, updateOrderDraft } from "@/modules/orders/service";
import { updateOrderDraftSchema } from "@/modules/orders/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("orders:read");
    const { id } = await context.params;
    const orderId = objectIdSchema.parse(id);
    const order = await getOrderById(ctx, orderId);
    return ok(order);
  },
);

export const PATCH = withRouteHandler(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("orders:edit_draft");
    const { id } = await context.params;
    const orderId = objectIdSchema.parse(id);
    const body = await parseJsonBody<unknown>(request);
    const input = updateOrderDraftSchema.parse(body);
    const updated = await updateOrderDraft(ctx, orderId, input);
    return ok(updated);
  },
);
