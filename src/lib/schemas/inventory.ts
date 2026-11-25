import * as z from 'zod';
import { parseAmountToCents } from '#lib/core/money.js';
import { parseQuantityInput } from '#lib/core/units.js';
import { unitSchema, uuidSchema } from './common.js';

/**
 * Inventory schemas.
 *
 * Quantities are decimals (the columns are `numeric(14,3)`), so they do not use
 * the integer-only `signedQuantitySchema` from `common.ts`. Money stays integer
 * minor units, as everywhere else.
 */

/** Three decimals is the precision of every quantity column. */
export function hasAtMostThreeDecimals(value: number): boolean {
	return Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6;
}

/** Quantity typed as text ("1,5", "0.250") -> number. */
export const quantityTextSchema = z
	.string({ message: 'Indica una cantidad' })
	.trim()
	.min(1, 'Indica una cantidad')
	.transform((value) => parseQuantityInput(value))
	.refine((value): value is number => value !== null, 'Cantidad no válida (máximo 3 decimales)');

/** Amount typed as text ("3,50") -> integer cents. Empty means zero. */
export const amountTextSchema = z
	.string()
	.trim()
	.transform((value) => parseAmountToCents(value === '' ? '0' : value))
	.refine((value): value is number => value !== null, 'Importe no válido');

/** Create/edit form for an ingredient (native form fields, so raw strings). */
export const ingredientFormSchema = z.object({
	name: z.string().trim().min(1, 'Escribe el nombre').max(120, 'Máximo 120 caracteres'),
	unit: unitSchema,
	minStock: quantityTextSchema,
	unitCost: amountTextSchema,
	barcode: z
		.string()
		.trim()
		.max(64, 'Máximo 64 caracteres')
		.transform((value) => value || null),
	storageNote: z
		.string()
		.trim()
		.max(200, 'Máximo 200 caracteres')
		.transform((value) => value || null),
	active: z.boolean()
});

export type IngredientFormInput = z.infer<typeof ingredientFormSchema>;

/**
 * A manual stock movement, exactly as it is queued for the outbox.
 *
 * `quantity` is signed: positive adds stock, negative removes it. The caller
 * decides the sign (entry positive, exit/waste negative, count = counted minus
 * the current balance), so the server never has to guess the intent.
 */
export const stockMovementInputSchema = z
	.object({
		ingredientId: uuidSchema,
		warehouseId: uuidSchema,
		type: z.enum(['adjustment', 'waste', 'count']),
		quantity: z
			.number()
			.finite()
			.refine((value) => value !== 0, 'La cantidad no puede ser 0')
			.refine(hasAtMostThreeDecimals, 'Máximo 3 decimales')
			.refine((value) => Math.abs(value) <= 1_000_000, 'Cantidad demasiado grande'),
		wasteReasonId: uuidSchema.nullish(),
		notes: z.string().trim().max(500, 'Máximo 500 caracteres').optional()
	})
	.refine((input) => input.type !== 'waste' || Boolean(input.wasteReasonId), {
		message: 'Indica el motivo de la merma',
		path: ['wasteReasonId']
	});

export type StockMovementInput = z.infer<typeof stockMovementInputSchema>;
