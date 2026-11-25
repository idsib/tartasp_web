import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/server/supabase/database.types.js';
import type { CreateOrderLineInput } from '#lib/schemas/orders.js';

/**
 * Shared resolution steps for taking and editing orders.
 *
 * Both form actions receive a customer (existing or new) and lines with a
 * free-text description. Keeping the lookup logic here means both flows behave
 * the same way.
 *
 * Products are NEVER created from an order: writing "Tarta de queso" on a
 * ticket must not silently grow the catalog. A line only links to a product
 * that already exists, and the name typed stays on the line either way.
 */

type Supabase = SupabaseClient<Database>;

export type Resolution<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

/** `productId` is null when the line is not linked to the catalog. */
export type ResolvedLine = { line: CreateOrderLineInput; productId: string | null };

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
 * Link each line to an existing catalog product by name. Never inserts.
 *
 * An explicit `productId` (carried by the edit form) wins, so renaming the
 * product on a line cannot point it at a different catalog row. When nothing
 * matches, the line keeps only its description.
 */
export async function resolveOrderLines(
	supabase: Supabase,
	lines: CreateOrderLineInput[]
): Promise<Resolution<ResolvedLine[]>> {
	const resolved: ResolvedLine[] = [];

	for (const line of lines) {
		const name = line.description.trim();

		if (line.productId) {
			const { data: byId, error: idError } = await supabase
				.from('products')
				.select('id')
				.eq('id', line.productId)
				.is('deleted_at', null)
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
			.is('deleted_at', null)
			.limit(1)
			.maybeSingle();
		if (lookupError) {
			return {
				ok: false,
				status: 500,
				error: `No se pudo consultar el catálogo: ${lookupError.message}`
			};
		}

		resolved.push({ line, productId: existingProduct?.id ?? null });
	}

	return { ok: true, value: resolved };
}
