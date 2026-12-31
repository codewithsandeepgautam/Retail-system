import { describe, expect, it } from "vitest";
import { calculateStockRunoutForecast } from "@/modules/assistant/forecast";

describe("stock runout forecast calculation", () => {
  it("computes remaining days from average dispatched units/day", () => {
    const result = calculateStockRunoutForecast({
      availableUnits: 120,
      dispatchedUnitsInPeriod: 90,
      periodDays: 30,
    });
    expect(result.status).toBe("OK");
    expect(result.avgDailyDispatched).toBe(3);
    expect(result.estimatedDaysRemaining).toBe(40);
    expect(result.note).toMatch(/Estimate/i);
  });

  it("reports insufficient data when there is no dispatch history", () => {
    const result = calculateStockRunoutForecast({
      availableUnits: 50,
      dispatchedUnitsInPeriod: 0,
      periodDays: 30,
    });
    expect(result.status).toBe("INSUFFICIENT_DATA");
    expect(result.estimatedDaysRemaining).toBeNull();
    expect(result.avgDailyDispatched).toBeNull();
    expect(result.note).toMatch(/Insufficient/i);
  });

  it("reports out of stock when available units are zero", () => {
    const result = calculateStockRunoutForecast({
      availableUnits: 0,
      dispatchedUnitsInPeriod: 30,
      periodDays: 30,
    });
    expect(result.status).toBe("OUT_OF_STOCK");
    expect(result.estimatedDaysRemaining).toBe(0);
  });
});
