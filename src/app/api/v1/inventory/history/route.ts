import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { listStockHistory } from "@/modules/inventory/service";
import { listStockHistoryQuerySchema } from "@/modules/inventory/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("inventory:read");
  const url = new URL(request.url);
  const query = listStockHistoryQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listStockHistory(ctx, query);
  return ok(result.items, result.meta);
});
