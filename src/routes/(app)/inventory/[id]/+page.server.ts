import { fail, redirect } from '@sveltejs/kit';
import { requirePermission } from '#lib/server/inventory/ingredients.js';
import type { Actions } from './$types';

/**
 * Delete an ingredient.
 *
 * Soft delete: `deleted_at` hides it from the stock screen and the dashboard
 * alerts, while `active = false` keeps it out of pickers. The ledger keeps
 * referencing the row, so a physical delete would break history and is not
 * offered.
 */
export const actions: Actions = {
	delete: async ({ params, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

		const ingredientId = params.id;
		if (!ingredientId || !/^[0-9a-f-]{36}$/i.test(ingredientId)) {
			return fail(404, { error: 'El ingrediente no existe.' });
		}

		const supabase = locals.supabase;
		const permitted = await requirePermission(supabase, 'catalog.write');
		if (!permitted.ok) return fail(permitted.status, { error: permitted.error });

		const { data: ingredient, error: readError } = await supabase
			.from('ingredients')
			.select('id, name, deleted_at')
			.eq('id', ingredientId)
			.maybeSingle();
		if (readError) {
			return fail(500, { error: `No se pudo leer el ingrediente: ${readError.message}` });
		}
		if (!ingredient) return fail(404, { error: 'El ingrediente no existe.' });

		if (!ingredient.deleted_at) {
			const { error } = await supabase
				.from('ingredients')
				.update({ deleted_at: new Date().toISOString(), active: false })
				.eq('id', ingredientId);
			if (error) {
				return fail(400, {
					error: `No se pudo eliminar el ingrediente: ${error.message}`
				});
			}
		}

		redirect(303, `/inventory?deleted=${encodeURIComponent(ingredient.name)}`);
	}
};
