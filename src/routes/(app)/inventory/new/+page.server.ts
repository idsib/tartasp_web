import { fail, redirect } from '@sveltejs/kit';
import { ingredientFormSchema } from '#lib/schemas/inventory.js';
import {
	ingredientColumns,
	ingredientSku,
	requirePermission
} from '#lib/server/inventory/ingredients.js';
import type { Actions } from './$types';

/**
 * Create an ingredient.
 *
 * The catalog is managed by hand (orders no longer create products or
 * ingredients as a side effect), so this is the entry point for anything the
 * bakery wants to count: flour, butter, boxes, candles.
 */
export const actions: Actions = {
	save: async ({ request, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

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

		const { error } = await supabase.from('ingredients').insert({
			sku: ingredientSku(),
			...ingredientColumns(parsed.data)
		});
		if (error) {
			const duplicate = error.code === '23505' ? ' Ese código de barras ya existe.' : '';
			return fail(400, { error: `No se pudo crear el ingrediente.${duplicate}` });
		}

		redirect(303, `/inventory?created=${encodeURIComponent(parsed.data.name)}`);
	}
};
