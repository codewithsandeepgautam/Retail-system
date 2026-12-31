import {
  created,
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { createOrderDraft, listOrders } from "@/modules/orders/service";
import { createOrderSchema, listOrdersQuerySchema } from "@/modules/orders/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("orders:read");
  const url = new URL(request.url);
  const query = listOrdersQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listOrders(ctx, query);
  return ok(result.items, result.meta);
});

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("orders:create");
  const body = await parseJsonBody<unknown>(request);
  const input = createOrderSchema.parse(body);
  const order = await createOrderDraft(ctx, input);
  return created(order);
});
