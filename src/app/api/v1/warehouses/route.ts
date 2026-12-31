import {
  created,
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { createWarehouse, listWarehouses } from "@/modules/inventory/service";
import { createWarehouseSchema } from "@/modules/inventory/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async () => {
  const ctx = await requirePermission("warehouses:read");
  const warehouses = await listWarehouses(ctx);
  return ok(warehouses);
});

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("warehouses:write");
  const body = await parseJsonBody<unknown>(request);
  const input = createWarehouseSchema.parse(body);
  const warehouse = await createWarehouse(ctx, input);
  return created(warehouse);
});
