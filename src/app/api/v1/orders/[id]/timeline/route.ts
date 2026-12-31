import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { objectIdSchema } from "@/lib/validation";
import { getOrderTimeline } from "@/modules/orders/service";

export const runtime = "nodejs";

export const GET = withRouteHandler(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("orders:read");
    const { id } = await context.params;
    const orderId = objectIdSchema.parse(id);
    const timeline = await getOrderTimeline(ctx, orderId);
    return ok(timeline);
  },
);
