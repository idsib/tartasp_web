import { fail, redirect } from '@sveltejs/kit';
import { createOrderInputSchema } from '#lib/schemas/orders.js';
import type { Actions } from './$types';

/**
 * Create an order.
 *
 * Server-side on purpose: the document code is gap-free (`next_code()`), the
 * totals are computed by PostgreSQL triggers, and every row must pass RLS. The
 * client form posts one JSON payload so the action validates the exact shape
 * the UI built, with the same zod schema the UI uses.
 *
 * Lines carry a description instead of a product id: existing products are
 * matched by name and new ones are created on the fly, which lets the bakery
 * take an order before its catalog is fully populated.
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
		let customerId = input.customerId ?? null;
		if (customerId) {
			const { data: existing, error } = await supabase
				.from('customers')
				.select('id')
				.eq('id', customerId)
				.maybeSingle();
			if (error) return fail(500, { error: `No se pudo leer el cliente: ${error.message}` });
			if (!existing) customerId = null;
		}

		if (!customerId) {
			const name = input.customerName?.trim();
			if (!name) return fail(400, { error: 'Escribe el nombre del cliente.' });

			const { data: created, error } = await supabase
				.from('customers')
				.insert({
					name,
					kind: 'individual',
					phone: input.customerPhone?.trim() || null,
					email: input.customerEmail?.trim() || null,
					address: input.deliveryAddress?.trim() || null
				})
				.select('id')
				.single();
			if (error || !created) {
				return fail(400, {
					error: `No se pudo crear el cliente: ${error?.message ?? 'sin respuesta'}`
				});
			}
			customerId = created.id;
		}

		// --- Products (resolved before the order exists) ---------------------
		// Doing this first means a catalog failure never leaves a half-written
		// order behind: there is nothing to roll back yet.
		const resolvedLines: { line: (typeof input.lines)[number]; productId: string }[] = [];

		for (const line of input.lines) {
			const name = line.description.trim();
			const pattern = name.replace(/[%_\\]/g, '\\$&');
			const { data: existingProduct, error: lookupError } = await supabase
				.from('products')
				.select('id')
				.ilike('name', pattern)
				.limit(1)
				.maybeSingle();
			if (lookupError) {
				return fail(500, { error: `No se pudo consultar el catálogo: ${lookupError.message}` });
			}

			if (existingProduct) {
				resolvedLines.push({ line, productId: existingProduct.id });
				continue;
			}

			const sku = `PED-${Date.now().toString(36).toUpperCase()}-${Math.random()
				.toString(36)
				.slice(2, 6)
				.toUpperCase()}`;
			const { data: product, error } = await supabase
				.from('products')
				.insert({
					sku,
					name,
					kind: 'other',
					price: line.unitPrice,
					tax_rate: 10,
					batch_size: 1,
					active: true
				})
				.select('id')
				.single();
			if (error || !product) {
				return fail(400, {
					error: `No se pudo dar de alta "${name}": ${error?.message ?? 'sin respuesta'}`
				});
			}
			resolvedLines.push({ line, productId: product.id });
		}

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

		// Any failure below leaves a half-written order behind: remove it.
		const cleanup = async () => {
			await supabase.from('orders').delete().eq('id', order.id);
		};

		// --- Lines -------------------------------------------------------------
		for (const { line, productId } of resolvedLines) {
			const name = line.description.trim();
			const { error: lineError } = await supabase.from('order_lines').insert({
				order_id: order.id,
				product_id: productId,
				quantity: line.quantity,
				unit_price: line.unitPrice,
				discount_percent: line.discountPercent,
				notes: line.notes?.trim() || null
			});
			if (lineError) {
				await cleanup();
				return fail(400, { error: `No se pudo guardar la línea "${name}": ${lineError.message}` });
			}
		}

		// --- Payments -----------------------------------------------------------
		for (const payment of input.payments) {
			const { error } = await supabase.from('payments').insert({
				order_id: order.id,
				amount: payment.amount,
				method: payment.method,
				reference: payment.reference?.trim() || null,
				recorded_by: session.user.id
			});
			if (error) {
				await cleanup();
				return fail(400, { error: `No se pudo registrar el cobro: ${error.message}` });
			}
		}

		redirect(303, `/orders?created=${encodeURIComponent(order.code)}`);
	}
};
