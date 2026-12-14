import * as z from 'zod';
import { parseAmountToCents } from '#lib/core/money.js';
import { isoDateSchema } from './common.js';

/**
 * Expense form validation schema.
 *
 * Parses euro text ("12,50", "1.234,56") into integer minor units (cents) and
 * ensures purchase amounts are strictly positive.
 */
export const expenseFormSchema = z.object({
	supplierName: z
		.string({ message: 'Escribe el supermercado o proveedor' })
		.trim()
		.min(1, 'Escribe el supermercado o proveedor')
		.max(150, 'Máximo 150 caracteres'),
	amount: z
		.string({ message: 'Indica el importe total' })
		.trim()
		.min(1, 'Indica el importe total')
		.transform((value) => parseAmountToCents(value))
		.refine(
			(value): value is number => value !== null && value > 0,
			'El precio debe ser mayor que 0 €'
		),
	purchasedAt: isoDateSchema
});

export type ExpenseFormInput = z.infer<typeof expenseFormSchema>;
