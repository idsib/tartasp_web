/**
 * Units of measure and conversions.
 *
 * Recipes and stock are declared in different units (a recipe may need 350 g
 * of flour while stock is tracked in kg). Conversions live here so the rules
 * are defined once and are testable in isolation.
 *
 * The canonical base unit for each family is:
 *   - mass   -> grams
 *   - volume -> millilitres
 *   - count  -> units (no conversion)
 */

export type UnitFamily = 'mass' | 'volume' | 'count';

export const UNITS = ['g', 'kg', 'ml', 'l', 'unit', 'dozen'] as const;
export type Unit = (typeof UNITS)[number];

/** How many base units one `unit` represents (undefined = not convertible). */
const TO_BASE: Record<Unit, { family: UnitFamily; factor: number | null }> = {
	g: { family: 'mass', factor: 1 },
	kg: { family: 'mass', factor: 1000 },
	ml: { family: 'volume', factor: 1 },
	l: { family: 'volume', factor: 1000 },
	unit: { family: 'count', factor: null },
	dozen: { family: 'count', factor: 12 }
};

export function unitFamily(unit: Unit): UnitFamily {
	return TO_BASE[unit].family;
}

/**
 * Convert a quantity between two units of the same family.
 * Returns `null` when the units are incompatible (e.g. grams -> litres).
 */
export function convertQuantity(quantity: number, from: Unit, to: Unit): number | null {
	const source = TO_BASE[from];
	const target = TO_BASE[to];
	if (source.family !== target.family || source.factor === null || target.factor === null) {
		return null;
	}
	if (source.factor === target.factor) return quantity;
	return (quantity * source.factor) / target.factor;
}

/** Smallest sensible display precision per unit family. */
export function formatQuantity(quantity: number, unit: Unit, locale = 'es-ES'): string {
	const fractionDigits = unit === 'g' || unit === 'ml' ? 0 : 2;
	return `${new Intl.NumberFormat(locale, {
		minimumFractionDigits: 0,
		maximumFractionDigits: fractionDigits
	}).format(quantity)} ${unit}`;
}

/**
 * Parse a user-typed quantity ("1,5", "0.250", "3") into a number.
 *
 * Stock columns are `numeric(14,3)`, so at most three decimals are accepted;
 * anything else is a typo, not a quantity. Returns `null` for invalid input so
 * the form can say "cantidad no válida" instead of silently storing 0.
 */
export function parseQuantityInput(input: string): number | null {
	const cleaned = input.trim().replace(/\s/g, '');
	if (cleaned === '') return null;

	const normalized = cleaned.replace(',', '.');
	if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null;

	const value = Number.parseFloat(normalized);
	if (!Number.isFinite(value)) return null;
	return Math.round(value * 1000) / 1000;
}

/** A stored quantity as editable text ("2.5" -> "2,5"), without trailing zeros. */
export function quantityToInput(value: number): string {
	if (!Number.isFinite(value)) throw new TypeError('quantity must be a finite number');
	return String(Number(value.toFixed(3))).replace('.', ',');
}
