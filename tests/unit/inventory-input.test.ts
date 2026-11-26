import { describe, expect, it } from 'vitest';
import { parseQuantityInput, quantityToInput } from '#lib/core/units.js';
import { isManualMovement } from '#lib/domain/inventory/stock.js';
import { ingredientFormSchema, stockMovementInputSchema } from '#lib/schemas/inventory.js';

const INGREDIENT_ID = '11111111-1111-4111-8111-111111111111';
const WAREHOUSE_ID = '22222222-2222-4222-8222-222222222222';
const REASON_ID = '33333333-3333-4333-8333-333333333333';

describe('quantity input', () => {
	it('accepts a comma or a dot as the decimal separator', () => {
		expect(parseQuantityInput('1,5')).toBe(1.5);
		expect(parseQuantityInput('0.250')).toBe(0.25);
		expect(parseQuantityInput('3')).toBe(3);
		expect(parseQuantityInput(' 2,75 ')).toBe(2.75);
	});

	it('rejects empty, negative and over-precise values instead of guessing', () => {
		expect(parseQuantityInput('')).toBeNull();
		expect(parseQuantityInput('-1')).toBeNull();
		expect(parseQuantityInput('abc')).toBeNull();
		// numeric(14,3): a fourth decimal is a typo, not a quantity.
		expect(parseQuantityInput('1.2345')).toBeNull();
		expect(parseQuantityInput('1,2,3')).toBeNull();
	});

	it('round-trips a stored quantity into editable text', () => {
		expect(quantityToInput(2.5)).toBe('2,5');
		expect(quantityToInput(3)).toBe('3');
		expect(quantityToInput(0.25)).toBe('0,25');
	});
});

describe('ingredient form schema', () => {
	it('parses the form strings into domain values', () => {
		const parsed = ingredientFormSchema.safeParse({
			name: '  Harina de trigo ',
			unit: 'kg',
			minStock: '2,5',
			unitCost: '1,20',
			barcode: '  ',
			storageNote: '',
			active: true
		});

		expect(parsed.success).toBe(true);
		if (!parsed.success) return;
		expect(parsed.data).toEqual({
			name: 'Harina de trigo',
			unit: 'kg',
			minStock: 2.5,
			unitCost: 120,
			barcode: null,
			storageNote: null,
			active: true
		});
	});

	it('rejects an empty name, an unknown unit or a malformed amount', () => {
		const base = {
			name: 'Harina',
			unit: 'kg',
			minStock: '1',
			unitCost: '2,50',
			barcode: '',
			storageNote: '',
			active: true
		};

		expect(ingredientFormSchema.safeParse({ ...base, name: '   ' }).success).toBe(false);
		expect(ingredientFormSchema.safeParse({ ...base, unit: 'lb' }).success).toBe(false);
		expect(ingredientFormSchema.safeParse({ ...base, unitCost: 'dos euros' }).success).toBe(false);
	});
});

describe('stock movement schema', () => {
	const base = {
		ingredientId: INGREDIENT_ID,
		warehouseId: WAREHOUSE_ID,
		type: 'adjustment' as const,
		quantity: -2.5,
		notes: 'Rotura'
	};

	it('accepts a signed manual movement', () => {
		expect(stockMovementInputSchema.safeParse(base).success).toBe(true);
	});

	it('rejects zero and more than three decimals', () => {
		expect(stockMovementInputSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
		expect(stockMovementInputSchema.safeParse({ ...base, quantity: 0.1234 }).success).toBe(false);
	});

	it('requires a waste reason for waste, but not for other movements', () => {
		expect(stockMovementInputSchema.safeParse({ ...base, type: 'waste' }).success).toBe(false);
		expect(
			stockMovementInputSchema.safeParse({
				...base,
				type: 'waste',
				wasteReasonId: REASON_ID
			}).success
		).toBe(true);
		expect(
			stockMovementInputSchema.safeParse({ ...base, type: 'count', quantity: 1 }).success
		).toBe(true);
	});
});

describe('manual movement guard', () => {
	it('only lets people undo movements they created by hand', () => {
		expect(isManualMovement('adjustment')).toBe(true);
		expect(isManualMovement('waste')).toBe(true);
		expect(isManualMovement('count')).toBe(true);

		expect(isManualMovement('purchase')).toBe(false);
		expect(isManualMovement('consumption')).toBe(false);
		expect(isManualMovement('transfer_in')).toBe(false);
		expect(isManualMovement('transfer_out')).toBe(false);
		expect(isManualMovement('return')).toBe(false);
	});
});
