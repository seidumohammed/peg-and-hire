/** Money is a whole number of the smallest unit. These functions only show and read it. */

export function decimals(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function showMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 10 ** decimals(currency));
}

/** Text for an input, such as "50.00". */
export function moneyToText(minor: number, currency: string): string {
  return (minor / 10 ** decimals(currency)).toFixed(decimals(currency));
}

/** Reads "1,250.5" or "50". Returns null when it is not an amount in this currency. */
export function textToMoney(text: string, currency: string): number | null {
  const places = decimals(currency);
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match) return null;
  const fraction = match[2] ?? '';
  if (fraction.length > places) return null;
  const minor = Number(match[1]!.replaceAll(',', '') + fraction.padEnd(places, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}
