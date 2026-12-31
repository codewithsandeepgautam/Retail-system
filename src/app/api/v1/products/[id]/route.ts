import {
  ok,
  parseJsonBody,
  requirePermission,
  withRouteHandler,
} from "@/lib/api-handler";
import { objectIdSchema } from "@/lib/validation";
import { getProductById, updateProduct } from "@/modules/products/service";
import { updateProductSchema } from "@/modules/products/validation";

export const runtime = "nodejs";

export const GET = withRouteHandler(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("products:read");
    const { id } = await context.params;
    const productId = objectIdSchema.parse(id);
    const product = await getProductById(ctx, productId);
    return ok(product);
  },
);

export const PATCH = withRouteHandler(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requirePermission("products:write");
    const { id } = await context.params;
    const productId = objectIdSchema.parse(id);
    const body = await parseJsonBody<unknown>(request);
    const input = updateProductSchema.parse(body);
    const updated = await updateProduct(ctx, productId, input);
    return ok(updated);
  },
);
