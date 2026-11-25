import { fail, redirect } from '@sveltejs/kit';
import { ingredientFormSchema } from '#lib/schemas/inventory.js';
import { ingredientColumns, requirePermission } from '#lib/server/inventory/ingredients.js';
import type { Actions } from './$types';

/**
 * Edit an ingredient.
 *
 * Deactivating (the `active` checkbox) is the way to retire something from the
 * catalog: the ledger keeps referencing it, so deleting is never an option.
 */
export const actions: Actions = {
	save: async ({ params, request, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

		const ingredientId = params.id;
		if (!ingredientId || !/^[0-9a-f-]{36}$/i.test(ingredientId)) {
			return fail(404, { error: 'El ingrediente no existe.' });
		}

		const formData = await request.formData();
		const parsed = ingredientFormSchema.safeParse({
			name: String(formData.get('name') ?? ''),
			unit: String(formData.get('unit') ?? ''),
			minStock: String(formData.get('minStock') ?? '0'),
			unitCost: String(formData.get('unitCost') ?? ''),
			barcode: String(formData.get('barcode') ?? ''),
			storageNote: String(formData.get('storageNote') ?? ''),
			active: formData.get('active') === 'on'
		});
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0]?.message ?? 'Revisa los datos.' });
		}

		const supabase = locals.supabase;
		const permitted = await requirePermission(supabase, 'catalog.write');
		if (!permitted.ok) return fail(permitted.status, { error: permitted.error });

		const { data: existing, error: readError } = await supabase
			.from('ingredients')
			.select('id')
			.eq('id', ingredientId)
			.maybeSingle();
		if (readError) {
			return fail(500, { error: `No se pudo leer el ingrediente: ${readError.message}` });
		}
		if (!existing) return fail(404, { error: 'El ingrediente no existe.' });

		const { error } = await supabase
			.from('ingredients')
			.update(ingredientColumns(parsed.data))
			.eq('id', ingredientId);
		if (error) {
			const duplicate = error.code === '23505' ? ' Ese código de barras ya existe.' : '';
			return fail(400, { error: `No se pudo guardar el ingrediente.${duplicate}` });
		}

		// `updated_at` is set by the database trigger; the detail screen pulls
		// the change as soon as it opens.
		redirect(303, `/inventory/${ingredientId}?updated=1`);
	}
};
