import { fail, redirect } from '@sveltejs/kit';
import { updateOrderInputSchema } from '#lib/schemas/orders.js';
import { resolveCustomer, resolveOrderLines } from '#lib/server/orders/resolve.js';
import type { Actions } from './$types';

/**
 * Edit an existing order.
 *
 * The header and the lines are written by `update_order_details()` in a single
 * transaction: a failure halfway cannot leave the order without lines or with
 * a total of zero. The document code is never sent, and PostgreSQL rejects any
 * attempt to change it.
 */
export const actions: Actions = {
	update: async ({ params, request, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

		const orderId = params.id;
		if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
			return fail(404, { error: 'El pedido no existe.' });
		}

		const formData = await request.formData();
		const raw = formData.get('payload');
		if (typeof raw !== 'string' || raw.trim() === '') {
			return fail(400, { error: 'No se recibieron los datos del pedido.' });
		}

		let json: unknown;
		try {
			json = JSON.parse(raw);
		} catch {
			return fail(400, { error: 'Los datos del pedido no son válidos.' });
		}

		const parsed = updateOrderInputSchema.safeParse(json);
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			return fail(400, { error: issue?.message ?? 'Revisa los datos del pedido.' });
		}
		const input = parsed.data;
		const supabase = locals.supabase;

		const { data: canWrite, error: permissionError } = await supabase.rpc('has_permission', {
			required_permission: 'orders.write'
		});
		if (permissionError) {
			return fail(500, { error: `No se pudo comprobar el permiso: ${permissionError.message}` });
		}
		if (!canWrite)
			return fail(403, { error: 'Tu usuario no tiene permiso para modificar pedidos.' });

		const { data: order, error: orderError } = await supabase
			.from('orders')
			.select('id, status, deleted_at')
			.eq('id', orderId)
			.maybeSingle();
		if (orderError) {
			return fail(500, { error: `No se pudo leer el pedido: ${orderError.message}` });
		}
		if (!order) return fail(404, { error: 'El pedido no existe.' });
		if (order.deleted_at) return fail(400, { error: 'Este pedido está eliminado.' });
		if (order.status === 'cancelled') {
			return fail(400, { error: 'Un pedido cancelado no se puede editar.' });
		}

		const customer = await resolveCustomer(supabase, input);
		if (!customer.ok) return fail(customer.status, { error: customer.error });

		const resolved = await resolveOrderLines(supabase, input.lines);
		if (!resolved.ok) return fail(resolved.status, { error: resolved.error });

		const lines = resolved.value.map(({ line, productId }) => ({
			product_id: productId,
			description: line.description.trim(),
			quantity: line.quantity,
			unit_price: line.unitPrice,
			discount_percent: line.discountPercent,
			notes: line.notes?.trim() || null
		}));

		const { error: updateError } = await supabase.rpc('update_order_details', {
			p_order_id: orderId,
			p_customer_id: customer.value,
			p_channel: input.channel,
			p_delivery_date: input.deliveryDate,
			p_delivery_slot: input.deliverySlot ?? '',
			p_delivery_address: input.deliveryAddress ?? '',
			p_notes: input.notes ?? '',
			p_lines: lines
		});
		if (updateError) {
			return fail(400, { error: `No se pudo guardar el pedido: ${updateError.message}` });
		}

		redirect(303, `/orders/${orderId}?updated=1`);
	}
};
