"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FiArrowDown, FiArrowUp, FiPlus, FiSearch, FiSliders } from "react-icons/fi";
import { toast } from "sonner";
import { z } from "zod";
import {
  EmptyState,
  ErrorBanner,
  PaginationControls,
} from "@/components/common/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DrawerContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/http-client";
import { formatPaiseToINR, rupeesInputToPaise } from "@/lib/money";
import { canViewFinancials, hasPermission } from "@/lib/permissions";
import type { Role } from "@/types/domain";

interface WarehouseItem {
  id: string;
  code: string;
  name: string;
}

interface InventoryRow {
  id: string;
  productId: string;
  warehouseId: string;
  sku: string;
  productName: string;
  category: string;
  reorderLevel: number;
  unit: string;
  unitPrice?: number;
  warehouseCode: string;
  warehouseName: string;
  onHand: number;
  reserved: number;
  available: number;
  isLowStock: boolean;
  updatedAt: string;
}

interface StockHistoryItem {
  id: string;
  action: string;
  quantity: number;
  deltaOnHand: number;
  deltaReserved: number;
  actorName: string;
  actorRole: string;
  reason: string;
  createdAt: string;
}

const createProductFormSchema = z.object({
  sku: z.string().trim().min(2, "SKU is required").max(48),
  name: z.string().trim().min(2, "Name is required").max(160),
  category: z.string().trim().min(2, "Category is required").max(80),
  unitPriceRupees: z.coerce.number().min(0, "Price cannot be negative"),
  reorderLevel: z.coerce.number().int().min(0),
  unit: z.string().trim().min(1).max(24).default("pcs"),
});

const adjustFormSchema = z.object({
  direction: z.enum(["IN", "OUT"]),
  quantity: z.coerce.number().int().positive("Enter a positive whole number"),
  reason: z.string().trim().min(4, "Provide a clear reason (4+ characters)").max(300),
});

export function InventoryProductsView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "SALES") as Role;
  const canWriteProducts = hasPermission(role, "products:write");
  const canAdjustStock = hasPermission(role, "inventory:adjust");
  const showFinancials = canViewFinancials(role);

  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get("page") ?? 1) || 1;
  const search = searchParams.get("search") ?? "";
  const warehouseId = searchParams.get("warehouseId") ?? "";
  const category = searchParams.get("category") ?? "";
  const lowStockOnly = searchParams.get("lowStockOnly") === "true";
  const sortBy = searchParams.get("sortBy") ?? "productName";
  const sortDir = (searchParams.get("sortDir") ?? "asc") as "asc" | "desc";

  const [searchInput, setSearchInput] = useState(search);
  const [selectedRow, setSelectedRow] = useState<InventoryRow | null>(null);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [adjustRow, setAdjustRow] = useState<InventoryRow | null>(null);

  const updateParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    router.replace(`/inventory/products?${params.toString()}`);
  };

  const warehousesQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => apiRequest<WarehouseItem[]>("/api/v1/warehouses"),
  });

  const categoriesQuery = useQuery({
    queryKey: ["products", "categories"],
    queryFn: () => apiRequest<{ categories: string[] }>("/api/v1/products?meta=categories"),
  });

  const queryString = new URLSearchParams({
    page: String(page),
    limit: "20",
    sortBy,
    sortDir,
    ...(search ? { search } : {}),
    ...(warehouseId ? { warehouseId } : {}),
    ...(category ? { category } : {}),
    ...(lowStockOnly ? { lowStockOnly: "true" } : {}),
  }).toString();

  const inventoryQuery = useQuery({
    queryKey: ["inventory", queryString],
    queryFn: () => apiRequest<InventoryRow[]>(`/api/v1/inventory?${queryString}`),
  });

  const historyQuery = useQuery({
    queryKey: ["inventory", "history", selectedRow?.warehouseId, selectedRow?.productId],
    enabled: Boolean(selectedRow),
    queryFn: () =>
      apiRequest<StockHistoryItem[]>(
        `/api/v1/inventory/history?warehouseId=${selectedRow!.warehouseId}&productId=${selectedRow!.productId}&limit=15`,
      ),
  });

  const createForm = useForm<z.input<typeof createProductFormSchema>>({
    resolver: zodResolver(createProductFormSchema),
    defaultValues: {
      sku: "",
      name: "",
      category: "",
      unitPriceRupees: 0,
      reorderLevel: 15,
      unit: "pcs",
    },
  });

  const adjustForm = useForm<z.input<typeof adjustFormSchema>>({
    resolver: zodResolver(adjustFormSchema),
    defaultValues: { direction: "IN", quantity: 1, reason: "" },
  });

  const createProductMutation = useMutation({
    mutationFn: (values: z.input<typeof createProductFormSchema>) => {
      const parsed = createProductFormSchema.parse(values);
      return apiRequest("/api/v1/products", {
        method: "POST",
        body: JSON.stringify({
          sku: parsed.sku,
          name: parsed.name,
          category: parsed.category,
          unitPrice: rupeesInputToPaise(parsed.unitPriceRupees),
          reorderLevel: parsed.reorderLevel,
          unit: parsed.unit,
          active: true,
        }),
      });
    },
    onSuccess: () => {
      toast.success("Product created");
      createForm.reset();
      setProductDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const adjustMutation = useMutation({
    mutationFn: (values: z.input<typeof adjustFormSchema>) => {
      if (!adjustRow) throw new Error("No inventory row selected");
      const parsed = adjustFormSchema.parse(values);
      return apiRequest("/api/v1/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          warehouseId: adjustRow.warehouseId,
          productId: adjustRow.productId,
          direction: parsed.direction,
          quantity: parsed.quantity,
          reason: parsed.reason,
        }),
      });
    },
    onSuccess: () => {
      toast.success("Stock updated and movement recorded");
      adjustForm.reset({ direction: "IN", quantity: 1, reason: "" });
      setAdjustRow(null);
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });

  const toggleSort = (col: string) => {
    const nextDir = sortBy === col && sortDir === "asc" ? "desc" : "asc";
    updateParams({ sortBy: col, sortDir: nextDir, page: "1" });
  };

  const renderSortIcon = (col: string) => {
    if (sortBy !== col) return null;
    return sortDir === "asc" ? (
      <FiArrowUp className="inline h-3 w-3 ml-1" />
    ) : (
      <FiArrowDown className="inline h-3 w-3 ml-1" />
    );
  };

  const rows = inventoryQuery.data?.data ?? [];
  const meta = inventoryQuery.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Inventory
          </h1>
          <p className="text-xs text-[#64748b]">
            On-hand, reserved, and derived available stock across warehouses
          </p>
        </div>

        {canWriteProducts ? (
          <Button size="sm" onClick={() => setProductDialogOpen(true)}>
            <FiPlus className="h-3.5 w-3.5" /> Add product
          </Button>
        ) : null}
      </div>

      {/* Compact Filter Toolbar */}
      <div className="stockora-card p-3 flex flex-wrap items-center gap-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ search: searchInput.trim() || null, page: "1" });
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search SKU or product name..."
            className="h-9 pl-9 text-xs"
          />
        </form>

        <Select
          aria-label="Filter by warehouse"
          value={warehouseId}
          onChange={(e) => updateParams({ warehouseId: e.target.value || null, page: "1" })}
          className="h-9 w-[170px] text-xs"
        >
          <option value="">All warehouses</option>
          {(warehousesQuery.data?.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => updateParams({ category: e.target.value || null, page: "1" })}
          className="h-9 w-[160px] text-xs"
        >
          <option value="">All categories</option>
          {(categoriesQuery.data?.data?.categories ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <label className="inline-flex h-9 items-center gap-2 rounded-[6px] border border-[#d6dce6] bg-white px-3 text-xs text-[#3f4d63] cursor-pointer">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) =>
              updateParams({ lowStockOnly: e.target.checked ? "true" : null, page: "1" })
            }
            className="accent-[#3652b3]"
          />
          Low stock only
        </label>
      </div>

      {inventoryQuery.isError ? (
        <ErrorBanner
          message={inventoryQuery.error.message}
          onRetry={() => inventoryQuery.refetch()}
        />
      ) : null}

      <div className="stockora-card overflow-hidden">
        <div className="stockora-table-wrap">
          <table className="stockora-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort("sku")}
                    className="font-medium text-left hover:text-[#182233] cursor-pointer"
                  >
                    SKU {renderSortIcon("sku")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort("productName")}
                    className="font-medium text-left hover:text-[#182233] cursor-pointer"
                  >
                    Product {renderSortIcon("productName")}
                  </button>
                </th>
                <th>Category</th>
                <th>Warehouse</th>
                {showFinancials ? <th className="text-right">Unit price</th> : null}
                <th className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("onHand")}
                    className="font-medium hover:text-[#182233] cursor-pointer"
                  >
                    On hand {renderSortIcon("onHand")}
                  </button>
                </th>
                <th className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("reserved")}
                    className="font-medium hover:text-[#182233] cursor-pointer"
                  >
                    Reserved {renderSortIcon("reserved")}
                  </button>
                </th>
                <th className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("available")}
                    className="font-medium hover:text-[#182233] cursor-pointer"
                  >
                    Available {renderSortIcon("available")}
                  </button>
                </th>
                <th className="text-right">Reorder</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {inventoryQuery.isLoading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={showFinancials ? 10 : 9}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={showFinancials ? 10 : 9} className="p-6">
                    <EmptyState
                      title="No inventory records match"
                      description="Try clearing search or warehouse filters, or add a product stock adjustment."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="font-mono text-xs text-[#3f4d63] whitespace-nowrap">
                      {row.sku}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setSelectedRow(row)}
                        className="text-left font-medium text-[#182233] hover:text-[#3652b3] hover:underline cursor-pointer"
                      >
                        {row.productName}
                      </button>
                    </td>
                    <td className="text-xs text-[#475569]">{row.category}</td>
                    <td className="text-xs font-medium text-[#475569]">{row.warehouseCode}</td>
                    {showFinancials ? (
                      <td className="text-right tabular-nums text-xs">
                        {row.unitPrice !== undefined ? formatPaiseToINR(row.unitPrice) : "—"}
                      </td>
                    ) : null}
                    <td className="text-right tabular-nums">{row.onHand}</td>
                    <td className="text-right tabular-nums text-[#475569]">{row.reserved}</td>
                    <td
                      className={`text-right tabular-nums font-semibold ${
                        row.isLowStock ? "text-[#92400e]" : "text-[#166534]"
                      }`}
                    >
                      {row.available}
                    </td>
                    <td className="text-right tabular-nums text-xs text-[#64748b]">
                      {row.reorderLevel}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedRow(row)}
                        >
                          History
                        </Button>
                        {canAdjustStock ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              adjustForm.reset({ direction: "IN", quantity: 1, reason: "" });
                              setAdjustRow(row);
                            }}
                          >
                            <FiSliders className="h-3 w-3" /> Adjust
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {meta ? (
          <PaginationControls
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            onPageChange={(nextPage) => updateParams({ page: String(nextPage) })}
          />
        ) : null}
      </div>

      {/* Product/Warehouse History Drawer */}
      <Dialog open={Boolean(selectedRow)} onOpenChange={(o) => !o && setSelectedRow(null)}>
        <DrawerContent
          title={selectedRow ? `${selectedRow.productName}` : "Inventory detail"}
          description={
            selectedRow
              ? `${selectedRow.sku} · ${selectedRow.warehouseCode} (${selectedRow.warehouseName})`
              : undefined
          }
        >
          {selectedRow ? (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-[6px] border border-[#e3e7ee] bg-[#fafbfc] p-3">
                  <p className="text-[11px] text-[#64748b]">On hand</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">{selectedRow.onHand}</p>
                </div>
                <div className="rounded-[6px] border border-[#e3e7ee] bg-[#fafbfc] p-3">
                  <p className="text-[11px] text-[#64748b]">Reserved</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">{selectedRow.reserved}</p>
                </div>
                <div className="rounded-[6px] border border-[#e3e7ee] bg-[#fafbfc] p-3">
                  <p className="text-[11px] text-[#64748b]">Available</p>
                  <p
                    className={`mt-1 text-lg font-semibold tabular-nums ${
                      selectedRow.isLowStock ? "text-[#92400e]" : "text-[#166534]"
                    }`}
                  >
                    {selectedRow.available}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-2.5 text-xs font-semibold text-[#182233]">
                  Recent stock movements
                </h3>
                {historyQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : (historyQuery.data?.data ?? []).length === 0 ? (
                  <p className="text-xs text-[#64748b]">No movement records yet.</p>
                ) : (
                  <ul className="divide-y divide-[#eef1f6] rounded-[6px] border border-[#e3e7ee]">
                    {(historyQuery.data?.data ?? []).map((entry) => (
                      <li key={entry.id} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#182233]">
                            {entry.action.replaceAll("_", " ")}
                          </span>
                          <span className="tabular-nums text-[#475569]">
                            OH {entry.deltaOnHand >= 0 ? `+${entry.deltaOnHand}` : entry.deltaOnHand}
                            {" · "}
                            Res {entry.deltaReserved >= 0 ? `+${entry.deltaReserved}` : entry.deltaReserved}
                          </span>
                        </div>
                        <p className="text-[#475569]">{entry.reason}</p>
                        <p className="text-[11px] text-[#64748b]">
                          {entry.actorName} ({entry.actorRole}) ·{" "}
                          {new Date(entry.createdAt).toLocaleString("en-IN")}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </DrawerContent>
      </Dialog>

      {/* Adjust Stock Modal */}
      <Dialog open={Boolean(adjustRow)} onOpenChange={(o) => !o && setAdjustRow(null)}>
        <DialogContent
          title="Adjust stock"
          description={
            adjustRow
              ? `${adjustRow.sku} at ${adjustRow.warehouseCode} · Currently ${adjustRow.onHand} on hand, ${adjustRow.reserved} reserved, ${adjustRow.available} available`
              : undefined
          }
        >
          <form
            onSubmit={adjustForm.handleSubmit((vals) => adjustMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="adj-dir">Adjustment type</Label>
                <Select id="adj-dir" {...adjustForm.register("direction")}>
                  <option value="IN">Increase on-hand (+)</option>
                  <option value="OUT">Decrease on-hand (−)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adj-qty">Quantity</Label>
                <Input
                  id="adj-qty"
                  type="number"
                  min={1}
                  step={1}
                  {...adjustForm.register("quantity")}
                />
                {adjustForm.formState.errors.quantity ? (
                  <p className="text-xs text-[#b42318]">
                    {adjustForm.formState.errors.quantity.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">Reason (required for audit trail)</Label>
              <Textarea
                id="adj-reason"
                placeholder="e.g., Cycle count reconciliation, damaged packaging, supplier restock..."
                {...adjustForm.register("reason")}
              />
              {adjustForm.formState.errors.reason ? (
                <p className="text-xs text-[#b42318]">
                  {adjustForm.formState.errors.reason.message}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAdjustRow(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={adjustMutation.isPending}>
                {adjustMutation.isPending ? "Saving..." : "Save adjustment"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Product Modal (Admin) */}
      <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
        <DialogContent
          title="Add product"
          description="Create a new SKU in your company catalog. Unit price is stored as integer paise."
        >
          <form
            onSubmit={createForm.handleSubmit((vals) => createProductMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prod-sku">SKU</Label>
                <Input id="prod-sku" placeholder="AUR-PRO-001" {...createForm.register("sku")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-cat">Category</Label>
                <Input id="prod-cat" placeholder="Headphones" {...createForm.register("category")} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-name">Product name</Label>
              <Input
                id="prod-name"
                placeholder="Studio Reference Monitor"
                {...createForm.register("name")}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prod-price">Price (INR)</Label>
                <Input
                  id="prod-price"
                  type="number"
                  min={0}
                  step="0.01"
                  {...createForm.register("unitPriceRupees")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-reorder">Reorder level</Label>
                <Input
                  id="prod-reorder"
                  type="number"
                  min={0}
                  step={1}
                  {...createForm.register("reorderLevel")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-unit">Unit</Label>
                <Input id="prod-unit" placeholder="pcs" {...createForm.register("unit")} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setProductDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createProductMutation.isPending}>
                {createProductMutation.isPending ? "Creating..." : "Create product"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
