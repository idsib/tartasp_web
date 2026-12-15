import { fail, redirect } from '@sveltejs/kit';
import { createOrderInputSchema } from '#lib/schemas/orders.js';
import { resolveCustomer, resolveOrderLines } from '#lib/server/orders/resolve.js';
import type { Actions } from './$types';

/**
 * Create an order.
 *
 * Server-side on purpose: the document code is assigned by the server, the
 * totals are computed by PostgreSQL triggers, and every row must pass RLS. The
 * client form posts one JSON payload so the action validates the exact shape
 * the UI built, with the same zod schema the UI uses.
 *
 * Lines carry the description the person typed plus an optional catalog link.
 * Taking an order never creates products: the catalog is managed on purpose,
 * not as a side effect of a ticket.
 */
export const actions: Actions = {
	create: async ({ request, locals }) => {
		const session = await locals.safeGetSession();
		if (!session) return fail(401, { error: 'La sesión ha caducado. Vuelve a iniciar sesión.' });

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

		const parsed = createOrderInputSchema.safeParse(json);
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			return fail(400, { error: issue?.message ?? 'Revisa los datos del pedido.' });
		}
		const input = parsed.data;
		const supabase = locals.supabase;

		// Explicit permission check first: a friendly message beats an RLS error.
		const { data: canWrite, error: permissionError } = await supabase.rpc('has_permission', {
			required_permission: 'orders.write'
		});
		if (permissionError) {
			return fail(500, { error: `No se pudo comprobar el permiso: ${permissionError.message}` });
		}
		if (!canWrite) return fail(403, { error: 'Tu usuario no tiene permiso para crear pedidos.' });

		// --- Customer -------------------------------------------------------
		const customer = await resolveCustomer(supabase, input);
		if (!customer.ok) return fail(customer.status, { error: customer.error });
		const customerId = customer.value;

		// --- Products (resolved before the order exists) ---------------------
		// Doing this first means a catalog failure never leaves a half-written
		// order behind: there is nothing to roll back yet.
		const resolved = await resolveOrderLines(supabase, input.lines);
		if (!resolved.ok) return fail(resolved.status, { error: resolved.error });
		const resolvedLines = resolved.value;

		// --- Document code (gap-free, server-assigned) -----------------------
		const { data: code, error: codeError } = await supabase.rpc('next_code', {
			sequence_name: 'order_code_seq',
			prefix: 'PED'
		});
		if (codeError || !code) {
			return fail(500, {
				error: `No se pudo generar el código del pedido: ${codeError?.message ?? 'sin respuesta'}`
			});
		}

		// --- Order ------------------------------------------------------------
		const { data: order, error: orderError } = await supabase
			.from('orders')
			.insert({
				code,
				customer_id: customerId,
				status: 'confirmed',
				channel: input.channel,
				delivery_date: input.deliveryDate,
				delivery_slot: input.deliverySlot?.trim() || null,
				delivery_address: input.deliveryAddress?.trim() || null,
				notes: input.notes?.trim() || null,
				created_by: session.user.id
			})
			.select('id, code')
			.single();
		if (orderError || !order) {
			return fail(400, {
				error: `No se pudo crear el pedido: ${orderError?.message ?? 'sin respuesta'}`
			});
		}

		// A failure below has to remove the header, but a sales user may create
		// orders without being allowed to delete them. Soft-delete when possible,
		// otherwise cancel the row so it is never left as a live empty order.
		const canCancel = session.profile?.role?.permissions?.includes('orders.cancel') ?? false;
		const cleanup = async (): Promise<string | null> => {
			const patch = canCancel
				? { deleted_at: new Date().toISOString() }
				: { status: 'cancelled' as const };
			const { error } = await supabase.from('orders').update(patch).eq('id', order.id);
			return error?.message ?? null;
		};

		// shortcut: header, lines and payments are three requests, not one
		// transaction. Lines and payments are bulk inserts so neither is partial;
		// a failure annuls the header. Move to a create_order RPC if creation ever
		// needs all-or-nothing.
		const lines = resolvedLines.map(({ line, productId }) => ({
			order_id: order.id,
			product_id: productId,
			description: line.description.trim(),
			quantity: line.quantity,
			unit_price: line.unitPrice,
			discount_percent: line.discountPercent,
			notes: line.notes?.trim() || null
		}));
		const { error: lineError } = await supabase.from('order_lines').insert(lines);
		if (lineError) {
			const cleanupError = await cleanup();
			return fail(400, {
				error: `No se pudieron guardar las líneas: ${lineError.message}${cleanupError ? `. El pedido incompleto no se pudo anular: ${cleanupError}` : ''}`
			});
		}

		if (input.payments.length > 0) {
			const { error } = await supabase.from('payments').insert(
				input.payments.map((payment) => ({
					order_id: order.id,
					amount: payment.amount,
					method: payment.method,
					reference: payment.reference?.trim() || null,
					recorded_by: session.user.id
				}))
			);
			if (error) {
				const cleanupError = await cleanup();
				return fail(400, {
					error: `No se pudo registrar el cobro: ${error.message}${cleanupError ? `. El pedido quedó sin anular: ${cleanupError}` : ''}`
				});
			}
		}

		redirect(303, `/orders?created=${encodeURIComponent(order.code)}`);
	},

	/**
	 * Soft-delete a customer.
	 *
	 * Moved here from the old Clientes screen so the list lives inside "Nuevo".
	 * It stays a server action (permission check + RLS) but returns the name
	 * instead of redirecting: the form being written above must survive.
	 */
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

		return { deleted: customer.name };
	}
};
