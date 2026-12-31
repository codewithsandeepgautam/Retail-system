import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { getTopProducts } from "@/modules/dashboard/service";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("dashboard:read");
  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit") ?? 8);
  const products = await getTopProducts(ctx, {
    range: url.searchParams.get("range"),
    limit: Number.isFinite(limitParam) ? limitParam : 8,
  });
  return ok(products);
});
