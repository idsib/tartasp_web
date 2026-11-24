import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

/**
 * Delete an order.
 *
 * Soft delete on purpose: the row gets `deleted_at` and disappears from every
 * device through the normal sync, while payments and the audit trail stay
 * intact. Only users with `orders.cancel` may do it (PostgreSQL enforces the
 * same rule in `guard_order_mutation`).
 *
 * Server-side because it is a destructive, permissioned action and there is no
 * meaningful offline story for it: the UI disables the button without network.
 */
export const actions: Actions = {
	delete: async ({ params, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

		const orderId = params.id;
		if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
			return fail(404, { error: 'El pedido no existe.' });
		}

		const supabase = locals.supabase;
		const { data: canCancel, error: permissionError } = await supabase.rpc('has_permission', {
			required_permission: 'orders.cancel'
		});
		if (permissionError) {
			return fail(500, { error: `No se pudo comprobar el permiso: ${permissionError.message}` });
		}
		if (!canCancel)
			return fail(403, { error: 'Tu usuario no tiene permiso para eliminar pedidos.' });

		const { data: order, error: orderError } = await supabase
			.from('orders')
			.select('id, code, deleted_at')
			.eq('id', orderId)
			.maybeSingle();
		if (orderError) {
			return fail(500, { error: `No se pudo leer el pedido: ${orderError.message}` });
		}
		if (!order) return fail(404, { error: 'El pedido no existe.' });
		if (order.deleted_at) redirect(303, `/orders?deleted=${encodeURIComponent(order.code)}`);

		const { error: deleteError } = await supabase
			.from('orders')
			.update({ deleted_at: new Date().toISOString() })
			.eq('id', orderId);
		if (deleteError) {
			return fail(400, { error: `No se pudo eliminar el pedido: ${deleteError.message}` });
		}

		redirect(303, `/orders?deleted=${encodeURIComponent(order.code)}`);
	}
};
