import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/server/supabase/database.types.js';
import type { CreateOrderLineInput } from '#lib/schemas/orders.js';

/**
 * Shared resolution steps for taking and editing orders.
 *
 * Both form actions receive a customer (existing or new) and lines described by
 * product name. Keeping the lookup/create logic here means the "type a product
 * that is not in the catalog yet" behaviour is identical in both flows.
 */

type Supabase = SupabaseClient<Database>;

export type Resolution<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

export type ResolvedLine = { line: CreateOrderLineInput; productId: string };

export type CustomerInput = {
	customerId?: string | null;
	customerName?: string;
	customerPhone?: string;
	customerEmail?: string;
	/** Used as the customer address when the record is created from an order. */
	deliveryAddress?: string;
};

/** Return the id of an existing customer, or create one from the form fields. */
export async function resolveCustomer(
	supabase: Supabase,
	input: CustomerInput
): Promise<Resolution<string>> {
	if (input.customerId) {
		const { data: existing, error } = await supabase
			.from('customers')
			.select('id')
			.eq('id', input.customerId)
			.maybeSingle();
		if (error) {
			return { ok: false, status: 500, error: `No se pudo leer el cliente: ${error.message}` };
		}
		if (existing) return { ok: true, value: existing.id };
	}

	const name = input.customerName?.trim();
	if (!name) return { ok: false, status: 400, error: 'Escribe el nombre del cliente.' };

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
		return {
			ok: false,
			status: 400,
			error: `No se pudo crear el cliente: ${error?.message ?? 'sin respuesta'}`
		};
	}
	return { ok: true, value: created.id };
}

/**
 * Match each line against the catalog by name, creating the product when it
 * does not exist yet. Resolving before touching the order keeps a catalog
 * failure from leaving a half-written document behind.
 */
export async function resolveOrderLines(
	supabase: Supabase,
	lines: CreateOrderLineInput[]
): Promise<Resolution<ResolvedLine[]>> {
	const resolved: ResolvedLine[] = [];

	for (const line of lines) {
		const name = line.description.trim();

		// An explicit product id wins: it comes from an existing line being
		// edited, so renaming the product must not fork a second catalog row.
		if (line.productId) {
			const { data: byId, error: idError } = await supabase
				.from('products')
				.select('id')
				.eq('id', line.productId)
				.maybeSingle();
			if (idError) {
				return {
					ok: false,
					status: 500,
					error: `No se pudo consultar el catálogo: ${idError.message}`
				};
			}
			if (byId) {
				resolved.push({ line, productId: byId.id });
				continue;
			}
		}

		const pattern = name.replace(/[%_\\]/g, '\\$&');
		const { data: existingProduct, error: lookupError } = await supabase
			.from('products')
			.select('id')
			.ilike('name', pattern)
			.limit(1)
			.maybeSingle();
		if (lookupError) {
			return {
				ok: false,
				status: 500,
				error: `No se pudo consultar el catálogo: ${lookupError.message}`
			};
		}

		if (existingProduct) {
			resolved.push({ line, productId: existingProduct.id });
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
				tax_rate: 0,
				batch_size: 1,
				active: true
			})
			.select('id')
			.single();
		if (error || !product) {
			return {
				ok: false,
				status: 400,
				error: `No se pudo dar de alta "${name}": ${error?.message ?? 'sin respuesta'}`
			};
		}
		resolved.push({ line, productId: product.id });
	}

	return { ok: true, value: resolved };
}
