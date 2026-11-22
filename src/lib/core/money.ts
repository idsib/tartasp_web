/**
 * Money and currency helpers.
 *
 * IMPORTANT: all monetary amounts are stored as integer **minor units**
 * (cents for EUR). Floating point arithmetic on currency is the single most
 * common source of off-by-a-fraction bugs in invoicing systems, so it is
 * banned here by construction: the domain layer only ever accepts integers.
 *
 * PostgreSQL column type: `bigint` (or `numeric` with explicit rounding rules
 * when storing per-line subtotals that must be summed on the server).
 */

/** Rounding mode used when splitting or prorating amounts. */
export type Rounding = 'half-up' | 'down' | 'up';

/** Divide `amount` by `parts`, distributing the remainder to the first items. */
export function splitEvenly(amount: number, parts: number): number[] {
	if (!Number.isInteger(amount)) throw new TypeError('amount must be an integer (cents)');
	if (!Number.isInteger(parts) || parts <= 0)
		throw new RangeError('parts must be a positive integer');

	const base = Math.floor(amount / parts);
	const remainder = amount - base * parts;

	return Array.from({ length: parts }, (_, index) => (index < remainder ? base + 1 : base));
}

/** Percent of `amount`, rounded half-up, still in minor units. */
export function percentOf(amount: number, percent: number): number {
	if (!Number.isInteger(amount)) throw new TypeError('amount must be an integer (cents)');
	const raw = (amount * percent) / 100;
	return Math.round(raw * 100) / 100 === raw ? Math.round(raw) : Math.round(raw);
}

/** Sum of a list of amounts, validating that each entry is an integer. */
export function sumAmounts(amounts: readonly number[]): number {
	return amounts.reduce((total, value) => {
		if (!Number.isInteger(value)) throw new TypeError(`amount must be an integer, got ${value}`);
		return total + value;
	}, 0);
}

/** Net amount before tax, given a gross amount and a tax rate in percent. */
export function netFromGross(gross: number, taxRatePercent: number): number {
	if (taxRatePercent < 0) throw new RangeError('taxRatePercent must be >= 0');
	return Math.round((gross * 100) / (100 + taxRatePercent));
}

/** Format minor units for display in Spanish (es-ES). */
export function formatMoney(cents: number, currency = 'EUR', locale = 'es-ES'): string {
	return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}

/** Minor units as editable text ("1250" -> "12,50"), for amount inputs. */
export function centsToInput(cents: number): string {
	if (!Number.isInteger(cents)) throw new TypeError('cents must be an integer');
	return (cents / 100).toFixed(2).replace('.', ',');
}

/** Format a unit price per kilo/litre for display. */
export function formatUnitPrice(cents: number, unit: string, locale = 'es-ES'): string {
	const per = new Intl.NumberFormat(locale, {
		style: 'currency',
		currency: 'EUR',
		maximumFractionDigits: 2
	}).format(cents / 100);
	return `${per}/${unit}`;
}

/**
 * Parse a user-typed amount into integer minor units.
 *
 * Accepts "12", "12,50", "12.50", "1.234,56" and ignores spaces and a trailing
 * "€". Returns `null` when the text is not a valid non-negative amount, so the
 * UI can show "importe no válido" instead of silently storing 0.
 */
export function parseAmountToCents(input: string): number | null {
	const cleaned = input.trim().replace(/[€\s]/g, '');
	if (cleaned === '') return null;

	// Both separators present: the dot groups thousands ("1.234,56").
	// Only a comma: decimal comma ("12,50").
	const normalized =
		cleaned.includes(',') && cleaned.includes('.')
			? cleaned.replace(/\./g, '').replace(',', '.')
			: cleaned.replace(',', '.');

	if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

	const value = Number.parseFloat(normalized);
	if (!Number.isFinite(value)) return null;
	return Math.round(value * 100);
}
