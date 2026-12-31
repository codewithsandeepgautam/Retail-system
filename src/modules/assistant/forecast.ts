export interface StockRunoutForecastResult {
  availableUnits: number;
  dispatchedUnitsInPeriod: number;
  periodDays: number;
  avgDailyDispatched: number | null;
  estimatedDaysRemaining: number | null;
  status: "OK" | "OUT_OF_STOCK" | "INSUFFICIENT_DATA";
  note: string;
}

/**
 * Pure forecast helper: available / average dispatched units per day.
 * Explicitly returns INSUFFICIENT_DATA when no dispatch history exists.
 */
export function calculateStockRunoutForecast(params: {
  availableUnits: number;
  dispatchedUnitsInPeriod: number;
  periodDays: number;
}): StockRunoutForecastResult {
  const safeAvailable = Math.max(0, Math.floor(params.availableUnits));
  const safeDispatched = Math.max(0, Math.floor(params.dispatchedUnitsInPeriod));
  const safeDays = Math.max(1, Math.floor(params.periodDays));

  if (safeAvailable === 0) {
    return {
      availableUnits: 0,
      dispatchedUnitsInPeriod: safeDispatched,
      periodDays: safeDays,
      avgDailyDispatched:
        safeDispatched > 0 ? Number((safeDispatched / safeDays).toFixed(2)) : null,
      estimatedDaysRemaining: 0,
      status: "OUT_OF_STOCK",
      note: "Estimate: zero available stock currently on hand.",
    };
  }

  if (safeDispatched === 0) {
    return {
      availableUnits: safeAvailable,
      dispatchedUnitsInPeriod: 0,
      periodDays: safeDays,
      avgDailyDispatched: null,
      estimatedDaysRemaining: null,
      status: "INSUFFICIENT_DATA",
      note: `Insufficient dispatch history over the past ${safeDays} days to estimate runout.`,
    };
  }

  const avgDaily = safeDispatched / safeDays;
  const daysRemaining = safeAvailable / avgDaily;

  return {
    availableUnits: safeAvailable,
    dispatchedUnitsInPeriod: safeDispatched,
    periodDays: safeDays,
    avgDailyDispatched: Number(avgDaily.toFixed(2)),
    estimatedDaysRemaining: Number(daysRemaining.toFixed(1)),
    status: "OK",
    note: `Estimate based on average ${avgDaily.toFixed(2)} dispatched units/day over the past ${safeDays} days.`,
  };
}
