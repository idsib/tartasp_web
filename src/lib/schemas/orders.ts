import * as z from 'zod';
import { moneySchema } from './common.js';

/**
 * Order schemas.
 *
 * Used by the order form (client, instant feedback) and the corresponding
 * form action (server, authoritative). A single schema means one truth.
 */

export const orderChannelSchema = z.enum(['phone', 'whatsapp', 'web', 'walk_in', 'other']);

export const paymentMethodSchema = z.enum(['cash', 'card', 'transfer', 'credit']);

export const orderLineInputSchema = z.object({
	productId: z.string().uuid(),
	quantity: z
		.number({ message: 'Cantidad requerida' })
		.int()
		.positive('La cantidad debe ser mayor que 0')
		.max(10_000),
	/** Unit price in minor units, prefilled from the product and editable. */
	unitPrice: moneySchema,
	discountPercent: z.number().int().min(0).max(100).default(0),
	notes: z.string().max(500).optional()
});

export const orderInputSchema = z.object({
	customerId: z.string().uuid(),
	channel: orderChannelSchema,
	deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida'),
	deliverySlot: z.string().max(40).optional(),
	deliveryAddress: z.string().max(500).nullish(),
	notes: z.string().max(2000).optional(),
	lines: z.array(orderLineInputSchema).min(1, 'Un pedido necesita al menos una linea'),
	/** Payment taken at order time (e.g. 50% deposit). */
	depositAmount: moneySchema.optional(),
	depositMethod: paymentMethodSchema.optional()
});

export type OrderInput = z.infer<typeof orderInputSchema>;
export type OrderLineInput = z.infer<typeof orderLineInputSchema>;

/**
 * "New order" payload.
 *
 * Lines carry their own description: the name typed on the ticket is stored on
 * the line and never creates a catalog product. A line is only linked to a
 * product that already exists.
 */
export const createOrderLineSchema = z.object({
	/**
	 * Known catalog product. The edit form carries it so a renamed line keeps
	 * pointing at the same product; when it is absent the line is matched by
	 * description but nothing is created.
	 */
	productId: z.string().uuid().optional(),
	description: z.string().trim().min(1, 'Describe el producto').max(200),
	quantity: z
		.number({ message: 'Cantidad requerida' })
		.int()
		.positive('La cantidad debe ser mayor que 0')
		.max(10_000),
	/** Unit price in minor units. */
	unitPrice: moneySchema,
	discountPercent: z.number().int().min(0).max(100).default(0),
	notes: z.string().trim().max(500).optional()
});

export const createOrderPaymentSchema = z.object({
	amount: moneySchema.min(1, 'El importe debe ser mayor que 0'),
	method: paymentMethodSchema,
	reference: z.string().trim().max(200).optional()
});

const orderFormSchema = z.object({
	/** Existing customer, or null/undefined to create one from the fields below. */
	customerId: z.string().uuid().nullish(),
	customerName: z.string().trim().max(200).optional(),
	customerPhone: z.string().trim().max(50).optional(),
	customerEmail: z.union([z.literal(''), z.email().max(200)]).optional(),
	channel: orderChannelSchema,
	deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de entrega invalida'),
	deliverySlot: z.string().trim().max(40).optional(),
	deliveryAddress: z.string().trim().max(500).optional(),
	notes: z.string().trim().max(2000).optional(),
	lines: z.array(createOrderLineSchema).min(1, 'Un pedido necesita al menos una linea').max(50),
	/** Deposits/collections taken at order time. */
	payments: z.array(createOrderPaymentSchema).max(10).default([])
});

const customerIsPresent = (value: { customerId?: string | null; customerName?: string }) =>
	Boolean(value.customerId) || Boolean(value.customerName);

const customerIsPresentIssue = {
	message: 'Elige un cliente o escribe su nombre',
	path: ['customerName']
};

export const createOrderInputSchema = orderFormSchema.refine(
	customerIsPresent,
	customerIsPresentIssue
);

/**
 * Editing an existing order. Payments are recorded from the order detail, not
 * here: a correction to the collection history is a separate concern.
 */
export const updateOrderInputSchema = orderFormSchema
	.omit({ payments: true })
	.refine(customerIsPresent, customerIsPresentIssue);

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderLineInput = z.infer<typeof createOrderLineSchema>;
export type CreateOrderPaymentInput = z.infer<typeof createOrderPaymentSchema>;
