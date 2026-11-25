import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/server/supabase/database.types.js';
import type { IngredientFormInput } from '#lib/schemas/inventory.js';

/**
 * Server-side helpers for the inventory screens.
 *
 * Ingredient CRUD goes through form actions (not the outbox): creating a
 * catalog entry is an occasional, deliberate task that benefits from a
 * server-side uniqueness check. Daily stock movements take the offline path.
 */

type Supabase = SupabaseClient<Database>;

export type PermissionResult = { ok: true } | { ok: false; status: number; error: string };

/** A friendly permission check beats an opaque RLS error in the form. */
export async function requirePermission(
	supabase: Supabase,
	permission: string
): Promise<PermissionResult> {
	const { data, error } = await supabase.rpc('has_permission', {
		required_permission: permission
	});
	if (error) {
		return { ok: false, status: 500, error: `No se pudo comprobar el permiso: ${error.message}` };
	}
	if (!data) {
		return { ok: false, status: 403, error: 'Tu usuario no tiene permiso para esta acción.' };
	}
	return { ok: true };
}

/** Columns shared by insert and update (the SKU is only assigned on creation). */
export function ingredientColumns(input: IngredientFormInput) {
	return {
		name: input.name,
		unit: input.unit,
		unit_cost: input.unitCost,
		min_stock: input.minStock,
		barcode: input.barcode,
		storage_note: input.storageNote,
		active: input.active
	};
}

/**
 * Human-readable SKU for a new ingredient. It is not a business document code
 * (no gap-free requirement), so the client-side clock and noise are enough and
 * the unique index is the final referee.
 */
export function ingredientSku(): string {
	const stamp = Date.now().toString(36).toUpperCase();
	const noise = Math.random().toString(36).slice(2, 6).toUpperCase();
	return `ING-${stamp}-${noise}`;
}
