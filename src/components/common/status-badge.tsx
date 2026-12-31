import { cn } from "@/lib/cn";
import type { OrderStatus, Role } from "@/types/domain";

const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  DRAFT: "bg-[#f1f3f7] text-[#475569] border-[#e2e8f0]",
  SUBMITTED: "bg-[#eef2fc] text-[#3652b3] border-[#cfd9f5]",
  APPROVED: "bg-[#e8f5ee] text-[#166534] border-[#c4e7d3]",
  PACKED: "bg-[#fef7e6] text-[#92400e] border-[#f4dfaa]",
  DISPATCHED: "bg-[#edf2ff] text-[#2b4c9b] border-[#ccd9fb]",
  DELIVERED: "bg-[#ecfdf3] text-[#166534] border-[#bbf7d0]",
  REJECTED: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
  CANCELLED: "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium tracking-[0.01em] whitespace-nowrap",
        ORDER_STATUS_STYLE[status],
      )}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

const ROLE_STYLE: Record<Role, string> = {
  ADMIN: "bg-[#eef2fc] text-[#2c4396] border-[#d3dcf6]",
  SALES: "bg-[#f0fdf4] text-[#166534] border-[#ccefd8]",
  WAREHOUSE: "bg-[#fef7e6] text-[#92400e] border-[#f3dda7]",
};

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        ROLE_STYLE[role],
      )}
    >
      {role.charAt(0) + role.slice(1).toLowerCase()}
    </span>
  );
}
