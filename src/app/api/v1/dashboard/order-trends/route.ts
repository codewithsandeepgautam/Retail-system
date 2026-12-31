import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { getOrderTrends } from "@/modules/dashboard/service";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("dashboard:read");
  const url = new URL(request.url);
  const trends = await getOrderTrends(ctx, url.searchParams.get("range"));
  return ok(trends);
});
