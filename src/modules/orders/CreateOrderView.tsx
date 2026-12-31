"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FiArrowLeft, FiPlus, FiTrash2 } from "react-icons/fi";
import { toast } from "sonner";
import { ErrorBanner } from "@/components/common/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, createIdempotencyKey } from "@/lib/http-client";
import { formatPaiseToINR } from "@/lib/money";
import { hasPermission } from "@/lib/permissions";
import type { Role } from "@/types/domain";

interface CustomerOption {
  id: string;
  name: string;
  city: string;
}

interface WarehouseOption {
  id: string;
  code: string;
  name: string;
}

interface ProductOption {
  id: string;
  sku: string;
  name: string;
  unitPrice?: number;
}

interface DraftLine {
  productId: string;
  quantity: number;
}

export function CreateOrderView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const canCreate = hasPermission(role, "orders:create");

  const router = useRouter();
  const queryClient = useQueryClient();

  const [customerId, setCustomerId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [notes, setNotes] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);

  const customersQuery = useQuery({
    queryKey: ["customers", "options"],
    queryFn: () => apiRequest<CustomerOption[]>("/api/v1/customers?page=1&limit=100"),
  });

  const warehousesQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => apiRequest<WarehouseOption[]>("/api/v1/warehouses"),
  });

  const productsQuery = useQuery({
    queryKey: ["products", "picker", productSearch],
    queryFn: () =>
      apiRequest<ProductOption[]>(
        `/api/v1/products?page=1&limit=50&active=true${
          productSearch.trim() ? `&search=${encodeURIComponent(productSearch.trim())}` : ""
        }`,
      ),
  });

  const productMap = useMemo(() => {
    const map = new Map<string, ProductOption>();
    for (const p of productsQuery.data?.data ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [productsQuery.data]);

  const [savedProducts, setSavedProducts] = useState<Record<string, ProductOption>>({});

  const addProductLine = (product: ProductOption) => {
    setSavedProducts((prev) => ({ ...prev, [product.id]: product }));
    setLines((prev) => {
      if (prev.some((l) => l.productId === product.id)) {
        return prev.map((l) =>
          l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
  };

  const subtotalPaise = lines.reduce((sum, line) => {
    const prod = savedProducts[line.productId] ?? productMap.get(line.productId);
    const price = prod?.unitPrice ?? 0;
    return sum + price * (Number.isSafeInteger(line.quantity) && line.quantity > 0 ? line.quantity : 0);
  }, 0);

  const createMutation = useMutation({
    mutationFn: async (submitImmediately: boolean) => {
      if (!customerId) throw new Error("Select a retail customer");
      if (!warehouseId) throw new Error("Select a fulfillment warehouse");
      if (lines.length === 0) throw new Error("Add at least one product line");
      for (const l of lines) {
        if (!Number.isSafeInteger(l.quantity) || l.quantity <= 0) {
          throw new Error("All line quantities must be positive whole numbers");
        }
      }

      const created = await apiRequest<{ id: string }>("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          warehouseId,
          items: lines,
          notes,
        }),
      });

      if (submitImmediately) {
        await apiRequest(`/api/v1/orders/${created.data.id}/submit`, {
          method: "POST",
          headers: {
            "Idempotency-Key": createIdempotencyKey("submit"),
          },
          body: JSON.stringify({}),
        });
      }

      return { id: created.data.id, submitted: submitImmediately };
    },
    onSuccess: (res) => {
      toast.success(
        res.submitted ? "Order created and submitted for approval" : "Order draft saved",
      );
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(`/orders/${res.id}`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (!canCreate) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="Only Sales users can create and submit new orders." />
        <Button asChild variant="outline" size="sm">
          <Link href="/orders">Back to orders</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748b] hover:text-[#182233]"
          >
            <FiArrowLeft className="h-3.5 w-3.5" /> Back to orders
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#182233]">
            Create order
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="stockora-card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#182233]">Order details</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="order-customer">Retail customer</Label>
                <Select
                  id="order-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">Select customer...</option>
                  {(customersQuery.data?.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="order-warehouse">Fulfillment warehouse</Label>
                <Select
                  id="order-warehouse"
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  <option value="">Select warehouse...</option>
                  {(warehousesQuery.data?.data ?? []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="order-notes">Notes (optional)</Label>
              <Textarea
                id="order-notes"
                placeholder="Delivery instructions or PO reference..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="stockora-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#182233]">Line items</h2>
              <span className="text-xs text-[#64748b]">
                Prices are snapshotted authoritatively on the server
              </span>
            </div>

            {lines.length === 0 ? (
              <p className="rounded-[6px] border border-dashed border-[#d6dce6] py-8 text-center text-xs text-[#64748b]">
                Select products from the catalog panel to add them to this order.
              </p>
            ) : (
              <div className="stockora-table-wrap">
                <table className="stockora-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="text-right">Unit price</th>
                      <th className="text-right w-28">Qty</th>
                      <th className="text-right">Line total</th>
                      <th className="w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line) => {
                      const prod =
                        savedProducts[line.productId] ?? productMap.get(line.productId);
                      const unitPrice = prod?.unitPrice ?? 0;
                      return (
                        <tr key={line.productId}>
                          <td>
                            <p className="text-xs font-medium text-[#182233]">
                              {prod?.name ?? "Product"}
                            </p>
                            <p className="font-mono text-[11px] text-[#64748b]">
                              {prod?.sku ?? line.productId}
                            </p>
                          </td>
                          <td className="text-right tabular-nums text-xs">
                            {formatPaiseToINR(unitPrice)}
                          </td>
                          <td className="text-right">
                            <Input
                              type="number"
                              min={1}
                              step={1}
                              value={line.quantity}
                              onChange={(e) => {
                                const val = Number.parseInt(e.target.value, 10);
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.productId === line.productId
                                      ? { ...l, quantity: Number.isNaN(val) ? 1 : val }
                                      : l,
                                  ),
                                );
                              }}
                              className="h-8 w-20 ml-auto text-right tabular-nums text-xs"
                            />
                          </td>
                          <td className="text-right tabular-nums text-xs font-medium">
                            {formatPaiseToINR(unitPrice * Math.max(0, line.quantity))}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              aria-label="Remove product"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((l) => l.productId !== line.productId),
                                )
                              }
                              className="rounded p-1 text-[#64748b] hover:bg-[#fef2f2] hover:text-[#991b1b] cursor-pointer"
                            >
                              <FiTrash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e7ee] pt-4">
              <div>
                <p className="text-xs text-[#64748b]">Estimated subtotal</p>
                <p className="text-lg font-semibold tabular-nums text-[#182233]">
                  {formatPaiseToINR(subtotalPaise)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={createMutation.isPending}
                  onClick={() => createMutation.mutate(false)}
                >
                  Save as draft
                </Button>
                <Button
                  disabled={createMutation.isPending}
                  onClick={() => createMutation.mutate(true)}
                >
                  {createMutation.isPending ? "Submitting..." : "Create & submit order"}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Product Picker Panel */}
        <div className="stockora-card p-4 space-y-3 h-fit">
          <h2 className="text-sm font-semibold text-[#182233]">Add products</h2>
          <Input
            placeholder="Search SKU or name..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            className="h-9 text-xs"
          />
          <ul className="max-h-[460px] divide-y divide-[#eef1f6] overflow-y-auto rounded-[6px] border border-[#e3e7ee]">
            {(productsQuery.data?.data ?? []).map((product) => (
              <li
                key={product.id}
                className="flex items-center justify-between gap-2 p-2.5 text-xs hover:bg-[#fafbfc]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#182233]">{product.name}</p>
                  <p className="text-[11px] text-[#64748b] tabular-nums">
                    {product.sku}
                    {product.unitPrice !== undefined
                      ? ` · ${formatPaiseToINR(product.unitPrice)}`
                      : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => addProductLine(product)}
                >
                  <FiPlus className="h-3 w-3" /> Add
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
