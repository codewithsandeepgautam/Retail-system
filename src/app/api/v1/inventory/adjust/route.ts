import {
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { adjustStock } from "@/modules/inventory/service";
import { adjustStockSchema } from "@/modules/inventory/validation";

export const runtime = "nodejs";

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("inventory:adjust");
  const body = await parseJsonBody<unknown>(request);
  const input = adjustStockSchema.parse(body);
  const result = await adjustStock(ctx, input);
  return ok(result);
});
