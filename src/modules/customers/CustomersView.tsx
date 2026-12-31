"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FiPlus, FiSearch } from "react-icons/fi";
import { toast } from "sonner";
import { z } from "zod";
import {
  EmptyState,
  ErrorBanner,
  PaginationControls,
} from "@/components/common/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/http-client";
import { hasPermission } from "@/lib/permissions";
import type { Role } from "@/types/domain";

interface CustomerRow {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  gstin: string;
}

const formSchema = z.object({
  name: z.string().trim().min(2).max(140),
  contactName: z.string().trim().max(120).default(""),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(32),
  address: z.string().trim().min(4).max(300),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  gstin: z.string().trim().max(20).default(""),
});

export function CustomersView() {
  const { data: session } = useSession();
  const role = (session?.user?.role ?? "WAREHOUSE") as Role;
  const canCreate = hasPermission(role, "customers:write");
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(searchParams.get("page") ?? 1) || 1;
  const search = searchParams.get("search") ?? "";
  const [searchInput, setSearchInput] = useState(search);
  const [open, setOpen] = useState(false);

  const updateParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    router.replace(`/customers?${params.toString()}`);
  };

  const qs = new URLSearchParams({
    page: String(page),
    limit: "20",
    ...(search ? { search } : {}),
  }).toString();

  const query = useQuery({
    queryKey: ["customers", qs],
    queryFn: () => apiRequest<CustomerRow[]>(`/api/v1/customers?${qs}`),
  });

  const form = useForm<z.input<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      contactName: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      gstin: "",
    },
  });

  const mutation = useMutation({
    mutationFn: (values: z.input<typeof formSchema>) => {
      const parsed = formSchema.parse(values);
      return apiRequest("/api/v1/customers", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
    },
    onSuccess: () => {
      toast.success("Customer added");
      form.reset();
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#182233]">
            Customers
          </h1>
          <p className="text-xs text-[#64748b]">
            Retail stores and buyer accounts purchasing from your company
          </p>
        </div>

        {canCreate ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <FiPlus className="h-3.5 w-3.5" /> Add customer
          </Button>
        ) : null}
      </div>

      <div className="stockora-card p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ search: searchInput.trim() || null, page: "1" });
          }}
          className="relative max-w-sm"
        >
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search retail store name..."
            className="h-9 pl-9 text-xs"
          />
        </form>
      </div>

      {query.isError ? (
        <ErrorBanner message={query.error.message} onRetry={() => query.refetch()} />
      ) : null}

      <div className="stockora-card overflow-hidden">
        <div className="stockora-table-wrap">
          <table className="stockora-table">
            <thead>
              <tr>
                <th>Store name</th>
                <th>Contact</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Location</th>
                <th>GSTIN</th>
              </tr>
            </thead>
            <tbody>
              {query.isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6}>
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6">
                    <EmptyState
                      title="No customers found"
                      description="Add a retail store customer to start creating orders."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium text-[#182233]">{c.name}</td>
                    <td className="text-xs text-[#475569]">{c.contactName || "—"}</td>
                    <td className="text-xs text-[#475569]">{c.email}</td>
                    <td className="text-xs tabular-nums text-[#475569]">{c.phone}</td>
                    <td className="text-xs text-[#475569]">
                      {c.city}, {c.state}
                    </td>
                    <td className="font-mono text-[11px] text-[#64748b]">
                      {c.gstin || "—"}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add customer" description="Register a retail store account.">
          <form
            onSubmit={form.handleSubmit((vals) => mutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-name">Store name</Label>
                <Input id="cust-name" placeholder="Apex Retail Indiranagar" {...form.register("name")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-contact">Contact person</Label>
                <Input id="cust-contact" placeholder="Rohan Kulkarni" {...form.register("contactName")} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-email">Email</Label>
                <Input id="cust-email" type="email" placeholder="buyer@store.in" {...form.register("email")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-phone">Phone</Label>
                <Input id="cust-phone" placeholder="+91 9876543210" {...form.register("phone")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-addr">Address</Label>
              <Input id="cust-addr" placeholder="100 Feet Road, Indiranagar" {...form.register("address")} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cust-city">City</Label>
                <Input id="cust-city" placeholder="Bengaluru" {...form.register("city")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-state">State</Label>
                <Input id="cust-state" placeholder="Karnataka" {...form.register("state")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-gstin">GSTIN</Label>
                <Input id="cust-gstin" placeholder="Optional" {...form.register("gstin")} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Saving..." : "Add customer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
