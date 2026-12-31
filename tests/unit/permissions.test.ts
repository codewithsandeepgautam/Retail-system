import { describe, expect, it } from "vitest";
import { canPerformOrderAction, canViewFinancials, hasPermission } from "@/lib/permissions";

describe("RBAC permissions matrix", () => {
  it("restricts catalog and warehouse mutations to ADMIN", () => {
    expect(hasPermission("ADMIN", "products:write")).toBe(true);
    expect(hasPermission("ADMIN", "warehouses:write")).toBe(true);
    expect(hasPermission("SALES", "products:write")).toBe(false);
    expect(hasPermission("WAREHOUSE", "warehouses:write")).toBe(false);
  });

  it("allows stock adjustments for ADMIN and WAREHOUSE only", () => {
    expect(hasPermission("ADMIN", "inventory:adjust")).toBe(true);
    expect(hasPermission("WAREHOUSE", "inventory:adjust")).toBe(true);
    expect(hasPermission("SALES", "inventory:adjust")).toBe(false);
  });

  it("hides financial data from WAREHOUSE role", () => {
    expect(canViewFinancials("ADMIN")).toBe(true);
    expect(canViewFinancials("SALES")).toBe(true);
    expect(canViewFinancials("WAREHOUSE")).toBe(false);
  });

  it("restricts customer creation to SALES", () => {
    expect(hasPermission("SALES", "customers:write")).toBe(true);
    expect(hasPermission("ADMIN", "customers:write")).toBe(false);
    expect(hasPermission("WAREHOUSE", "customers:write")).toBe(false);
  });

  it("separates order workflow actions strictly by role", () => {
    expect(canPerformOrderAction("SALES", "submit")).toBe(true);
    expect(canPerformOrderAction("ADMIN", "approve")).toBe(true);
    expect(canPerformOrderAction("ADMIN", "reject")).toBe(true);
    expect(canPerformOrderAction("ADMIN", "cancel")).toBe(true);
    expect(canPerformOrderAction("WAREHOUSE", "pack")).toBe(true);
    expect(canPerformOrderAction("WAREHOUSE", "dispatch")).toBe(true);
    expect(canPerformOrderAction("WAREHOUSE", "deliver")).toBe(true);

    expect(canPerformOrderAction("SALES", "approve")).toBe(false);
    expect(canPerformOrderAction("WAREHOUSE", "cancel")).toBe(false);
    expect(canPerformOrderAction("ADMIN", "dispatch")).toBe(false);
  });
});
