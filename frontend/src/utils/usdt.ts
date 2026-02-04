/** USDT uses 6 decimal places (smallest unit = 0.000001 USDT). */
const USDT_DECIMALS = 6;
const USDT_MULTIPLIER = 10 ** USDT_DECIMALS;

/**
 * Convert stored postPrice (smallest units, e.g. "1000000") to human-readable USDT (e.g. "1").
 * Use for display only.
 */
export function postPriceToDisplay(raw: string | null | undefined): string {
  if (raw == null || raw.trim() === '') return '';
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 0) return '';
  if (n === 0) return '0';
  const usdt = n / USDT_MULTIPLIER;
  return usdt % 1 === 0 ? String(Math.round(usdt)) : String(usdt);
}

/**
 * Convert user input (USDT, e.g. "1" or "1.5") to smallest units string for API (e.g. "1000000").
 * When user types "1", this returns "1000000".
 */
export function displayToPostPrice(display: string): string {
  const trimmed = display.trim();
  if (trimmed === '') return '';
  const n = parseFloat(trimmed.replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(n) || n < 0) return '';
  const smallest = Math.round(n * USDT_MULTIPLIER);
  return String(smallest);
}
