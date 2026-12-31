export const ROLES = ["ADMIN", "SALES", "WAREHOUSE"] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_ACTIONS = [
  "submit",
  "approve",
  "reject",
  "pack",
  "dispatch",
  "deliver",
  "cancel",
] as const;
export type OrderAction = (typeof ORDER_ACTIONS)[number];

export const STOCK_MOVEMENT_ACTIONS = [
  "RESERVE",
  "RELEASE",
  "DISPATCH",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "INITIAL_STOCK",
] as const;
export type StockMovementAction = (typeof STOCK_MOVEMENT_ACTIONS)[number];

export interface AuthContext {
  userId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  email: string;
  name: string;
  role: Role;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;
