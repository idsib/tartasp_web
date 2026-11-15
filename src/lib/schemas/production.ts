import * as z from 'zod';

/**
 * Recipe and production schemas.
 */

export const productKindSchema = z.enum([
	'cake',
	'tart',
	'pastry',
	'semi_elaborated',
	'beverage',
	'other'
]);

export const recipeLineInputSchema = z.object({
	ingredientId: z.string().uuid(),
	quantity: z.number().positive('La cantidad debe ser mayor que 0').max(1_000_000),
	unit: z.string().min(1),
	wastePercent: z.number().min(0).max(100).default(0),
	sortOrder: z.number().int().min(0).default(0)
});

export const recipeInputSchema = z.object({
	productId: z.string().uuid(),
	name: z.string().min(1).max(160),
	yieldQuantity: z.number().positive('El rendimiento debe ser mayor que 0'),
	yieldUnit: z.string().min(1),
	prepMinutes: z.number().int().min(0).max(10_000).optional(),
	instructions: z.array(z.string().min(1).max(2000)).max(50).optional(),
	lines: z.array(recipeLineInputSchema).min(1, 'Una receta necesita ingredientes')
});

export type RecipeInput = z.infer<typeof recipeInputSchema>;
export type RecipeLineInput = z.infer<typeof recipeLineInputSchema>;

export const productionStatusSchema = z.enum(['planned', 'in_progress', 'completed', 'cancelled']);

export const productionOrderInputSchema = z.object({
	productId: z.string().uuid(),
	recipeId: z.string().uuid(),
	plannedQuantity: z.number().positive('La cantidad planificada debe ser mayor que 0'),
	scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha invalida'),
	orderId: z.string().uuid().optional(),
	notes: z.string().max(2000).optional()
});

export type ProductionOrderInput = z.infer<typeof productionOrderInputSchema>;
