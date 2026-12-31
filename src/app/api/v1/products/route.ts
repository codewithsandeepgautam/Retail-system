import {
  created,
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import {
  createProduct,
  getProductCategories,
  listProducts,
} from "@/modules/products/service";
import {
  createProductSchema,
  listProductsQuerySchema,
} from "@/modules/products/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("products:read");
  const url = new URL(request.url);
  if (url.searchParams.get("meta") === "categories") {
    const categories = await getProductCategories(ctx);
    return ok({ categories });
  }
  const query = listProductsQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listProducts(ctx, query);
  return ok(result.items, result.meta);
});

export const POST = withRouteHandler(async (request: Request) => {
  const ctx = await requirePermission("products:write");
  const body = await parseJsonBody<unknown>(request);
  const input = createProductSchema.parse(body);
  const product = await createProduct(ctx, input);
  return created(product);
});
