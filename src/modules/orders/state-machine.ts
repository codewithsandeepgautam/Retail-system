import { conflict } from "@/lib/errors";
import { assertPermission, ORDER_ACTION_PERMISSION } from "@/lib/permissions";
import type { OrderAction, OrderStatus, Role } from "@/types/domain";

export interface TransitionDefinition {
  action: OrderAction;
  allowedFrom: ReadonlyArray<OrderStatus>;
  toStatus: OrderStatus;
  stockEffect: "NONE" | "RESERVE" | "DISPATCH" | "RELEASE";
}

/**
 * Centralized order lifecycle state machine.
 *
 * DRAFT -> SUBMITTED -> APPROVED -> PACKED -> DISPATCHED -> DELIVERED
 * SUBMITTED -> REJECTED
 * APPROVED | PACKED -> CANCELLED
 */
export const ORDER_TRANSITIONS: Record<OrderAction, TransitionDefinition> = {
  submit: {
    action: "submit",
    allowedFrom: ["DRAFT"],
    toStatus: "SUBMITTED",
    stockEffect: "NONE",
  },
  approve: {
    action: "approve",
    allowedFrom: ["SUBMITTED"],
    toStatus: "APPROVED",
    stockEffect: "RESERVE",
  },
  reject: {
    action: "reject",
    allowedFrom: ["SUBMITTED"],
    toStatus: "REJECTED",
    stockEffect: "NONE",
  },
  pack: {
    action: "pack",
    allowedFrom: ["APPROVED"],
    toStatus: "PACKED",
    stockEffect: "NONE",
  },
  dispatch: {
    action: "dispatch",
    allowedFrom: ["PACKED"],
    toStatus: "DISPATCHED",
    stockEffect: "DISPATCH",
  },
  deliver: {
    action: "deliver",
    allowedFrom: ["DISPATCHED"],
    toStatus: "DELIVERED",
    stockEffect: "NONE",
  },
  cancel: {
    action: "cancel",
    allowedFrom: ["APPROVED", "PACKED"],
    toStatus: "CANCELLED",
    stockEffect: "RELEASE",
  },
};

export function validateTransition(
  currentStatus: OrderStatus,
  action: OrderAction,
  role: Role,
): TransitionDefinition {
  // Check role authorization first so unauthorized users receive 403 regardless
  // of order state.
  assertPermission(role, ORDER_ACTION_PERMISSION[action]);

  const definition = ORDER_TRANSITIONS[action];
  if (!definition.allowedFrom.includes(currentStatus)) {
    throw conflict(
      `Cannot ${action} an order in ${currentStatus} status. Allowed from: ${definition.allowedFrom.join(", ")}.`,
      { currentStatus, action, allowedFrom: definition.allowedFrom },
      "INVALID_ORDER_TRANSITION",
    );
  }
  return definition;
}

export function getAvailableActions(status: OrderStatus, role: Role): OrderAction[] {
  return (Object.keys(ORDER_TRANSITIONS) as OrderAction[]).filter((action) => {
    const def = ORDER_TRANSITIONS[action];
    if (!def.allowedFrom.includes(status)) return false;
    try {
      assertPermission(role, ORDER_ACTION_PERMISSION[action]);
      return true;
    } catch {
      return false;
    }
  });
}

export const PENDING_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  "SUBMITTED",
  "APPROVED",
  "PACKED",
];

export const REVENUE_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  "APPROVED",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
];
