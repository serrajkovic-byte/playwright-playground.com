/**
 * Converts a non-negative USD amount to cents, rounding half up.
 * Decimal input is a string to avoid floating-point rounding errors.
 */
export function dollarsToCents(amount: string): number {
  const match = /^\$?((?:\d{1,3}(?:,\d{3})+|\d+))(?:\.(\d+))?$/.exec(amount.trim());
  if (!match) {
    throw new Error('Invalid USD amount.');
  }

  const dollars = BigInt(match[1].replace(/,/g, ''));
  const fraction = (match[2] ?? '').padEnd(3, '0');
  let cents = dollars * 100n + BigInt(fraction.slice(0, 2));
  if (fraction[2] >= '5') {
    cents += 1n;
  }
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('USD amount exceeds the safe integer range.');
  }

  return Number(cents);
}

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Formats an amount in cents the way the shop shows it, for example 149900 -> "$1,499.00". */
export function formatUsd(cents: number): string {
  return usdFormatter.format(cents / 100);
}
