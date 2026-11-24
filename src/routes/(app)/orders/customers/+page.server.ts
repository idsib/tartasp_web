import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

/**
 * Delete a customer.
 *
 * Soft delete: the customer disappears from the list and from the "existing
 * customer" picker, but orders that already reference it keep showing the name.
 * A physical delete is impossible by design (`orders.customer_id` is RESTRICT)
 * and would erase the history that makes the order documents readable.
 */
export const actions: Actions = {
	delete: async ({ request, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

		const formData = await request.formData();
		const customerId = String(formData.get('customerId') ?? '');
		if (!/^[0-9a-f-]{36}$/i.test(customerId)) {
			return fail(404, { error: 'El cliente no existe.' });
		}

		const supabase = locals.supabase;
		const { data: canWrite, error: permissionError } = await supabase.rpc('has_permission', {
			required_permission: 'orders.write'
		});
		if (permissionError) {
			return fail(500, { error: `No se pudo comprobar el permiso: ${permissionError.message}` });
		}
		if (!canWrite)
			return fail(403, { error: 'Tu usuario no tiene permiso para eliminar clientes.' });

		const { data: customer, error: customerError } = await supabase
			.from('customers')
			.select('id, name, deleted_at')
			.eq('id', customerId)
			.maybeSingle();
		if (customerError) {
			return fail(500, { error: `No se pudo leer el cliente: ${customerError.message}` });
		}
		if (!customer) return fail(404, { error: 'El cliente no existe.' });

		if (!customer.deleted_at) {
			const { error: deleteError } = await supabase
				.from('customers')
				.update({ deleted_at: new Date().toISOString() })
				.eq('id', customerId);
			if (deleteError) {
				return fail(400, { error: `No se pudo eliminar el cliente: ${deleteError.message}` });
			}
		}

		redirect(303, `/orders/customers?deleted=${encodeURIComponent(customer.name)}`);
	}
};
