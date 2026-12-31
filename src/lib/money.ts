/**
 * Monetary values are stored as non-negative integer paise (INR * 100)
 * to eliminate IEEE-754 floating-point rounding discrepancies.
 */
export function assertPaise(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid integer paise for ${label}: ${value}`);
  }
  return value;
}

export function calculateLineTotalPaise(unitPricePaise: number, quantity: number): number {
  assertPaise(unitPricePaise, "unitPrice");
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new Error(`Invalid positive safe integer quantity: ${quantity}`);
  }
  const total = unitPricePaise * quantity;
  if (!Number.isSafeInteger(total)) {
    throw new Error("Order line total exceeds safe integer range");
  }
  return total;
}

export function calculateOrderTotalPaise(
  items: ReadonlyArray<{ unitPricePaise: number; quantity: number }>,
): number {
  let sum = 0;
  for (const item of items) {
    sum += calculateLineTotalPaise(item.unitPricePaise, item.quantity);
    if (!Number.isSafeInteger(sum)) {
      throw new Error("Order total exceeds safe integer range");
    }
  }
  return sum;
}

export function formatPaiseToINR(paise: number, showDecimals = false): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(rupees);
}

export function formatCompactINR(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 10_000_000) {
    return `₹${(rupees / 10_000_000).toFixed(2)} Cr`;
  }
  if (rupees >= 100_000) {
    return `₹${(rupees / 100_000).toFixed(2)} L`;
  }
  if (rupees >= 1_000) {
    return `₹${(rupees / 1_000).toFixed(1)}k`;
  }
  return formatPaiseToINR(paise);
}

export function rupeesInputToPaise(rupees: number): number {
  const rounded = Math.round(rupees * 100);
  return assertPaise(rounded, "price");
}
