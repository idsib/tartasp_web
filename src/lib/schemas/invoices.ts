import * as z from 'zod';
import { isoDateSchema, moneySchema } from './common.js';

/**
 * Invoice input schema.
 *
 * Used by the client form before writing anything to Dexie. Keeping name and
 * line rules here means the preview and the saved row validate the same shape.
 */

export const invoiceLineInputSchema = z.object({
	deliveryNote: z.string().trim().max(60),
	lineDate: z.union([z.literal(''), isoDateSchema]),
	description: z.string().trim().min(1, 'Describe el producto').max(200),
	quantity: z
		.number({ message: 'Cantidad requerida' })
		.int('La cantidad debe ser un número entero')
		.positive('La cantidad debe ser mayor que 0')
		.max(10_000),
	unitPrice: moneySchema
});

export const invoiceInputSchema = z.object({
	number: z
		.string()
		.trim()
		.min(1, 'Escribe el número de la factura')
		.max(60, 'El número de la factura es demasiado largo')
		.nullish(),
	orderId: z.string().uuid().nullish(),
	customerId: z.string().uuid().nullish(),
	customerName: z.string().trim().min(1, 'Escribe el cliente').max(200),
	customerTaxId: z.string().trim().max(50),
	customerAddress: z.string().trim().max(300),
	issuedAt: isoDateSchema,
	shipping: moneySchema,
	vatRate: z
		.number({ message: 'IVA no válido' })
		.min(0, 'El IVA no puede ser negativo')
		.max(100, 'El IVA no puede superar el 100%'),
	lines: z.array(invoiceLineInputSchema).min(1, 'Añade al menos una línea').max(50)
});

export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceLineInput = z.infer<typeof invoiceLineInputSchema>;
