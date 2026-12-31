import { forbidden } from "@/lib/errors";
import type { OrderAction, Role } from "@/types/domain";

export type Permission =
  | "dashboard:read"
  | "dashboard:financials"
  | "products:read"
  | "products:write"
  | "warehouses:read"
  | "warehouses:write"
  | "inventory:read"
  | "inventory:adjust"
  | "customers:read"
  | "customers:write"
  | "orders:read"
  | "orders:financials"
  | "orders:create"
  | "orders:edit_draft"
  | "orders:submit"
  | "orders:approve"
  | "orders:reject"
  | "orders:pack"
  | "orders:dispatch"
  | "orders:deliver"
  | "orders:cancel"
  | "assistant:chat"
  | "assistant:usage_read";

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  ADMIN: new Set<Permission>([
    "dashboard:read",
    "dashboard:financials",
    "products:read",
    "products:write",
    "warehouses:read",
    "warehouses:write",
    "inventory:read",
    "inventory:adjust",
    "customers:read",
    "orders:read",
    "orders:financials",
    "orders:approve",
    "orders:reject",
    "orders:cancel",
    "assistant:chat",
    "assistant:usage_read",
  ]),
  SALES: new Set<Permission>([
    "dashboard:read",
    "dashboard:financials",
    "products:read",
    "warehouses:read",
    "inventory:read",
    "customers:read",
    "customers:write",
    "orders:read",
    "orders:financials",
    "orders:create",
    "orders:edit_draft",
    "orders:submit",
    "assistant:chat",
  ]),
  WAREHOUSE: new Set<Permission>([
    "dashboard:read",
    "products:read",
    "warehouses:read",
    "inventory:read",
    "inventory:adjust",
    "customers:read",
    "orders:read",
    "orders:pack",
    "orders:dispatch",
    "orders:deliver",
    "assistant:chat",
  ]),
};

export const ORDER_ACTION_PERMISSION: Record<OrderAction, Permission> = {
  submit: "orders:submit",
  approve: "orders:approve",
  reject: "orders:reject",
  pack: "orders:pack",
  dispatch: "orders:dispatch",
  deliver: "orders:deliver",
  cancel: "orders:cancel",
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function assertPermission(role: Role, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw forbidden(`Role ${role} does not have permission: ${permission}`);
  }
}

export function canPerformOrderAction(role: Role, action: OrderAction): boolean {
  return hasPermission(role, ORDER_ACTION_PERMISSION[action]);
}

export function canViewFinancials(role: Role): boolean {
  return hasPermission(role, "orders:financials");
}
