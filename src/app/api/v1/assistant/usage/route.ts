import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { listAiUsageLogs } from "@/modules/assistant/service";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("assistant:usage_read");
  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit") ?? 50);
  const logs = await listAiUsageLogs(ctx, Number.isFinite(limitParam) ? limitParam : 50);
  return ok(logs);
});
