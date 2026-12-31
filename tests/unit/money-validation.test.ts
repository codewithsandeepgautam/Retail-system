import { describe, expect, it } from "vitest";
import {
  calculateLineTotalPaise,
  calculateOrderTotalPaise,
  rupeesInputToPaise,
} from "@/lib/money";
import {
  canonicalizeValue,
  computeRequestFingerprint,
  escapePrefixRegex,
  positiveSafeIntSchema,
} from "@/lib/validation";

describe("integer paise pricing & validation helpers", () => {
  it("computes exact integer line and order totals without float drift", () => {
    expect(rupeesInputToPaise(19.99)).toBe(1999);
    expect(calculateLineTotalPaise(1999, 3)).toBe(5997);
    expect(
      calculateOrderTotalPaise([
        { unitPricePaise: 1999, quantity: 3 },
        { unitPricePaise: 50000, quantity: 2 },
      ]),
    ).toBe(105997);
  });

  it("rejects non-integer or negative prices and quantities", () => {
    expect(() => calculateLineTotalPaise(100.5, 2)).toThrow();
    expect(() => calculateLineTotalPaise(-100, 2)).toThrow();
    expect(() => calculateLineTotalPaise(100, 0)).toThrow();
    expect(() => calculateLineTotalPaise(100, 1.5)).toThrow();
    expect(positiveSafeIntSchema.safeParse(0).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(-3).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(2.5).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(5).success).toBe(true);
  });

  it("escapes regex metacharacters for safe prefix search", () => {
    expect(escapePrefixRegex("AUR-(PRO)+.*")).toBe("^aur-\\(pro\\)\\+\\.\\*");
  });

  it("produces deterministic idempotency fingerprints regardless of key order", () => {
    const a = computeRequestFingerprint({
      method: "POST",
      action: "cancel",
      targetId: "abc",
      payload: { reason: "delayed", extra: undefined },
    });
    const b = computeRequestFingerprint({
      method: "post",
      action: "cancel",
      targetId: "abc",
      payload: canonicalizeValue({ reason: "delayed" }),
    });
    const c = computeRequestFingerprint({
      method: "POST",
      action: "cancel",
      targetId: "abc",
      payload: { reason: "different" },
    });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
