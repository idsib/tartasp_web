import * as z from 'zod';
import { isoDateSchema } from './common.js';

/**
 * Staff schemas: employment data, worked hours, absences.
 */

export const staffRoleSchema = z.enum([
	'admin',
	'manager',
	'pastry_chef',
	'baker',
	'sales',
	'accountant'
]);

export const contractTypeSchema = z.enum(['permanent', 'temporary', 'part_time', 'apprentice']);

export const staffInputSchema = z.object({
	fullName: z.string().min(2, 'Nombre demasiado corto').max(120),
	roleId: z.string().uuid().optional(),
	phone: z.string().max(40).optional(),
	email: z.email().optional(),
	hireDate: isoDateSchema,
	contractType: contractTypeSchema,
	hourlyRate: z.number().int().min(0).max(10_000_000).optional(),
	weeklyHours: z.number().int().min(0).max(80).optional()
});

export type StaffInput = z.infer<typeof staffInputSchema>;

export const workLogInputSchema = z.object({
	staffId: z.string().uuid(),
	workDate: isoDateSchema,
	startedAt: z
		.string()
		.regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
		.nullish(),
	endedAt: z
		.string()
		.regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
		.nullish(),
	breakMinutes: z.number().int().min(0).max(600).default(0),
	notes: z.string().max(500).optional()
});

export type WorkLogInput = z.infer<typeof workLogInputSchema>;

/**
 * Business rule enforced here because it depends on two fields at once:
 * the shift must not end before it starts.
 */
export function validateWorkLogTimes(input: WorkLogInput): string | null {
	if (!input.startedAt || !input.endedAt) return null;
	if (input.startedAt >= input.endedAt) {
		return 'La hora de salida debe ser posterior a la de entrada';
	}
	return null;
}

export const absenceInputSchema = z.object({
	staffId: z.string().uuid(),
	date: isoDateSchema,
	endDate: isoDateSchema.nullish(),
	type: z.enum(['sick', 'vacation', 'unpaid', 'training', 'other']),
	reason: z.string().max(500).optional()
});

export type AbsenceInput = z.infer<typeof absenceInputSchema>;
