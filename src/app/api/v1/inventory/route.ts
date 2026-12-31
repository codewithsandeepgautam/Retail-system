import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { listInventory } from "@/modules/inventory/service";
import { listInventoryQuerySchema } from "@/modules/inventory/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("inventory:read");
  const url = new URL(request.url);
  const query = listInventoryQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listInventory(ctx, query);
  return ok(result.items, result.meta);
});
