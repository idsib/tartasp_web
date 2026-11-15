import * as z from 'zod';
import { UNITS } from '#lib/core/units.js';

/**
 * Shared validation schemas.
 *
 * One definition per concept, reused by the server (authoritative) and the
 * client (instant feedback). This is what prevents the two sides from
 * disagreeing about what a valid order looks like.
 */

/** UUID string. */
export const uuidSchema = z.string().uuid();

/** ISO `yyyy-mm-dd`. */
export const isoDateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida (formato esperado: AAAA-MM-DD)');

/** HH:mm local time. */
export const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Hora invalida');

/** Integer minor units (cents), >= 0. */
export const moneySchema = z
	.number({ message: 'Importe requerido' })
	.int('El importe no admite decimales (se almacena en centimos)')
	.min(0);

/** Signed integer quantity, used for stock movements. */
export const signedQuantitySchema = z
	.number()
	.int()
	.refine((value) => value !== 0, 'La cantidad no puede ser 0');

export const unitSchema = z.enum(UNITS);

/** Postal address. */
export const postalAddressSchema = z.object({
	line1: z.string().min(1),
	line2: z.string().optional(),
	city: z.string().min(1),
	postalCode: z.string().min(3),
	country: z.string().length(2).optional()
});

/** Contact person. */
export const contactSchema = z.object({
	label: z.string().min(1),
	name: z.string().optional(),
	phone: z.string().optional(),
	email: z.email().optional()
});
