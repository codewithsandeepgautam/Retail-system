import {
  created,
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { createCustomer, listCustomers } from "@/modules/customers/service";
import {
  createCustomerSchema,
  listCustomersQuerySchema,
} from "@/modules/customers/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("customers:read");
  const url = new URL(request.url);
  const query = listCustomersQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listCustomers(ctx, query);
  return ok(result.items, result.meta);
});

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("customers:write");
  const body = await parseJsonBody<unknown>(request);
  const input = createCustomerSchema.parse(body);
  const customer = await createCustomer(ctx, input);
  return created(customer);
});
