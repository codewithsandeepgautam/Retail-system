import { ok, requirePermission, withRouteHandler } from "@/lib/api-handler";
import { objectIdSchema } from "@/lib/validation";
import { getCustomerById } from "@/modules/customers/service";

export const runtime = "nodejs";

export const GET = withRouteHandler(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("customers:read");
    const { id } = await context.params;
    const customerId = objectIdSchema.parse(id);
    const customer = await getCustomerById(ctx, customerId);
    return ok(customer);
  },
);
