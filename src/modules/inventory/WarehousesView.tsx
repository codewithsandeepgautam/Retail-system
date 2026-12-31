"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FiMapPin, FiPlus } from "react-icons/fi";
import { toast } from "sonner";
import { z } from "zod";
import { EmptyState, ErrorBanner } from "@/components/common/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/http-client";
import { hasPermission } from "@/lib/permissions";
import type { Role } from "@/types/domain";

interface WarehouseItem {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  active: boolean;
}

const formSchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(4).max(300),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
});

export function WarehousesView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "SALES") as Role;
  const canCreate = hasPermission(role, "warehouses:write");
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const query = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => apiRequest<WarehouseItem[]>("/api/v1/warehouses"),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { code: "", name: "", address: "", city: "", state: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof formSchema>) =>
      apiRequest("/api/v1/warehouses", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      toast.success("Warehouse added");
      form.reset();
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["warehouses"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const warehouses = query.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Warehouses
          </h1>
          <p className="text-xs text-[#64748b]">
            Fulfillment locations assigned to your company
          </p>
        </div>

        {canCreate ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <FiPlus className="h-3.5 w-3.5" /> Add warehouse
          </Button>
        ) : null}
      </div>

      {query.isError ? (
        <ErrorBanner message={query.error.message} onRetry={() => query.refetch()} />
      ) : null}

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : warehouses.length === 0 ? (
        <EmptyState
          title="No warehouses yet"
          description="Add a warehouse to start tracking inventory and fulfilling retail orders."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {warehouses.map((wh) => (
            <div key={wh.id} className="stockora-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#eef2fc] text-[#3652b3]">
                    <FiMapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-[#182233]">{wh.name}</h2>
                    <p className="font-mono text-xs text-[#64748b]">{wh.code}</p>
                  </div>
                </div>
                <span className="rounded-[5px] border border-[#c4e7d3] bg-[#ecfdf3] px-2 py-0.5 text-[11px] font-medium text-[#166534]">
                  Active
                </span>
              </div>

              <p className="text-xs text-[#475569]">
                {wh.address}, {wh.city}, {wh.state}
              </p>

              <div className="flex gap-3 pt-1 text-xs">
                <Link
                  href={`/inventory/products?warehouseId=${wh.id}`}
                  className="font-medium text-[#3652b3] hover:underline"
                >
                  View stock
                </Link>
                <Link
                  href={`/inventory/stock-history?warehouseId=${wh.id}`}
                  className="font-medium text-[#475569] hover:text-[#182233] hover:underline"
                >
                  View movement history
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add warehouse" description="Register a new fulfillment site.">
          <form
            onSubmit={form.handleSubmit((vals) => mutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wh-code">Code</Label>
                <Input id="wh-code" placeholder="BLR-NORTH" {...form.register("code")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wh-name">Name</Label>
                <Input id="wh-name" placeholder="Bengaluru North Hub" {...form.register("name")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-addr">Address</Label>
              <Input id="wh-addr" placeholder="Plot 14, Peenya Industrial Estate" {...form.register("address")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wh-city">City</Label>
                <Input id="wh-city" placeholder="Bengaluru" {...form.register("city")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wh-state">State</Label>
                <Input id="wh-state" placeholder="Karnataka" {...form.register("state")} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Saving..." : "Create warehouse"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
