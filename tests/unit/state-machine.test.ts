import { describe, expect, it } from "vitest";
import { getAvailableActions, validateTransition } from "@/modules/orders/state-machine";

describe("order state machine", () => {
  it("allows valid lifecycle transitions for authorized roles", () => {
    expect(validateTransition("DRAFT", "submit", "SALES").toStatus).toBe("SUBMITTED");
    expect(validateTransition("SUBMITTED", "approve", "ADMIN").toStatus).toBe("APPROVED");
    expect(validateTransition("SUBMITTED", "reject", "ADMIN").toStatus).toBe("REJECTED");
    expect(validateTransition("APPROVED", "pack", "WAREHOUSE").toStatus).toBe("PACKED");
    expect(validateTransition("PACKED", "dispatch", "WAREHOUSE").toStatus).toBe("DISPATCHED");
    expect(validateTransition("DISPATCHED", "deliver", "WAREHOUSE").toStatus).toBe("DELIVERED");
    expect(validateTransition("APPROVED", "cancel", "ADMIN").toStatus).toBe("CANCELLED");
    expect(validateTransition("PACKED", "cancel", "ADMIN").toStatus).toBe("CANCELLED");
  });

  it("rejects unauthorized roles with 403 even on valid states", () => {
    expect(() => validateTransition("SUBMITTED", "approve", "SALES")).toThrowError(/permission/i);
    expect(() => validateTransition("SUBMITTED", "approve", "WAREHOUSE")).toThrowError(/permission/i);
    expect(() => validateTransition("APPROVED", "pack", "ADMIN")).toThrowError(/permission/i);
    expect(() => validateTransition("APPROVED", "pack", "SALES")).toThrowError(/permission/i);
    expect(() => validateTransition("PACKED", "dispatch", "ADMIN")).toThrowError(/permission/i);
    expect(() => validateTransition("DRAFT", "submit", "ADMIN")).toThrowError(/permission/i);
    expect(() => validateTransition("APPROVED", "cancel", "WAREHOUSE")).toThrowError(/permission/i);
  });

  it("rejects illegal state jumps with 409 conflict", () => {
    expect(() => validateTransition("DRAFT", "approve", "ADMIN")).toThrowError(/Cannot approve/);
    expect(() => validateTransition("SUBMITTED", "pack", "WAREHOUSE")).toThrowError(/Cannot pack/);
    expect(() => validateTransition("APPROVED", "dispatch", "WAREHOUSE")).toThrowError(/Cannot dispatch/);
    expect(() => validateTransition("DISPATCHED", "cancel", "ADMIN")).toThrowError(/Cannot cancel/);
    expect(() => validateTransition("REJECTED", "approve", "ADMIN")).toThrowError(/Cannot approve/);
    expect(() => validateTransition("DELIVERED", "cancel", "ADMIN")).toThrowError(/Cannot cancel/);
    expect(() => validateTransition("CANCELLED", "pack", "WAREHOUSE")).toThrowError(/Cannot pack/);
  });

  it("reports role-appropriate available actions", () => {
    expect(getAvailableActions("DRAFT", "SALES")).toEqual(["submit"]);
    expect(getAvailableActions("DRAFT", "ADMIN")).toEqual([]);
    expect(getAvailableActions("SUBMITTED", "ADMIN")).toEqual(["approve", "reject"]);
    expect(getAvailableActions("APPROVED", "WAREHOUSE")).toEqual(["pack"]);
    expect(getAvailableActions("APPROVED", "ADMIN")).toEqual(["cancel"]);
    expect(getAvailableActions("PACKED", "WAREHOUSE")).toEqual(["dispatch"]);
    expect(getAvailableActions("PACKED", "ADMIN")).toEqual(["cancel"]);
    expect(getAvailableActions("DISPATCHED", "WAREHOUSE")).toEqual(["deliver"]);
    expect(getAvailableActions("DELIVERED", "WAREHOUSE")).toEqual([]);
  });
});
