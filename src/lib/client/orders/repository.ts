import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { enqueue } from '#lib/client/sync/engine.js';
import { uuid } from '#lib/core/ids.js';
import { today } from '#lib/core/dates.js';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';
import type { OrderChannel, OrderStatus, PaymentMethod } from '#lib/domain/orders/order.js';

/**
 * Orders repository (browser only).
 *
 * Reads come from Dexie — the sync engine fills it from Supabase and it keeps
 * answering with no network. Writes that the server can derive (order creation,
 * which needs a server-assigned code and trigger-computed totals) go through the
 * form action; the two mutations that are safe to queue offline (recording a
 * payment, moving an order through its status machine) go through the outbox.
 *
 * NOTE: rows are snake_case because the local cache mirrors PostgreSQL columns
 * one-to-one (see docs/architecture.md). The Dexie table typings in db.ts use
 * the camelCase domain types, so the casts below are the single place where
 * that boundary is acknowledged.
 */

export type CustomerRow = {
	id: string;
	name: string;
	kind: 'individual' | 'company';
	email: string | null;
	phone: string | null;
	address: string | null;
	tax_id: string | null;
	notes: string | null;
	/** Soft delete: hidden from pickers, still shown on historical orders. */
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type OrderRow = {
	id: string;
	code: string;
	customer_id: string;
	status: OrderStatus;
	channel: OrderChannel;
	delivery_date: string;
	delivery_slot: string | null;
	delivery_address: string | null;
	notes: string | null;
	subtotal: number;
	tax_total: number;
	total: number;
	paid_total: number;
	delivered_at: string | null;
	cancelled_at: string | null;
	/** Soft delete: the row stays for the audit trail but disappears from the app. */
	deleted_at: string | null;
	created_by: string | null;
	created_at: string;
	updated_at: string;
};

export type OrderLineRow = {
	id: string;
	order_id: string;
	/** Null when the line is not linked to a catalog product. */
	product_id: string | null;
	description: string;
	quantity: number;
	unit_price: number;
	discount_percent: number;
	line_total: number;
	notes: string | null;
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type PaymentRow = {
	id: string;
	order_id: string;
	amount: number;
	method: PaymentMethod;
	paid_at: string;
	reference: string | null;
	recorded_by: string | null;
	/** Soft delete: anulled collection, kept for the audit trail. */
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type ProductRow = {
	id: string;
	name: string;
	price: number;
	tax_rate: number;
	active: boolean;
	/** Soft delete: hidden from the order form's suggestions. */
	deleted_at: string | null;
};

export type OrderOverview = {
	order: OrderRow;
	customer: CustomerRow | null;
	/**
	 * Money recorded against the order, derived from its payment rows.
	 *
	 * `orders.paid_total` is a server-computed cache: a payment queued on this
	 * device only reaches that column after the sync round-trip. Summing the
	 * rows already cached keeps the list and the dashboard in agreement.
	 */
	paidTotal: number;
};

export type CustomerOverview = {
	customer: CustomerRow;
	/** Non-deleted orders, used to warn before deleting a customer. */
	orderCount: number;
};

export type OrderDetail = {
	order: OrderRow;
	customer: CustomerRow | null;
	lines: OrderLineRow[];
	payments: PaymentRow[];
	/** Product id -> display name, so line rows stay readable after a rename. */
	productNames: Map<string, string>;
};

/**
 * Result of watching one order.
 *
 * `deleted` is separate from `missing` on purpose: a soft-deleted order is in
 * the cache but must not be rendered, and the screen says so instead of
 * pretending it never arrived on this device.
 */
export type OrderDetailResult =
	{ state: 'ok'; detail: OrderDetail } | { state: 'deleted' } | { state: 'missing' };

const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const customersTable = db.customers as unknown as EntityTable<CustomerRow, 'id'>;
const orderLinesTable = db.order_lines as unknown as EntityTable<OrderLineRow, 'id'>;
const paymentsTable = db.payments as unknown as EntityTable<PaymentRow, 'id'>;
const productsTable = db.products as unknown as EntityTable<ProductRow, 'id'>;

/** Upcoming deliveries first, then most recent history. */
function compareOrders(a: OrderRow, b: OrderRow, reference: string): number {
	const aUpcoming = a.delivery_date >= reference;
	const bUpcoming = b.delivery_date >= reference;
	if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
	return aUpcoming
		? a.delivery_date.localeCompare(b.delivery_date)
		: b.delivery_date.localeCompare(a.delivery_date);
}

/** Live list of orders joined with their customer, ordered for the shop floor. */
export function watchOrdersOverview() {
	return liveQuery(async () => {
		const [orders, customers, payments] = await Promise.all([
			ordersTable.toArray(),
			customersTable.toArray(),
			paymentsTable.toArray()
		]);
		const byId = new Map(customers.map((customer) => [customer.id, customer]));
		const paidById = paidTotalsByOrder(payments, (payment) => payment.order_id);
		const reference = today();

		return orders
			.filter((order) => !order.deleted_at && order.status !== 'cancelled')
			.map<OrderOverview>((order) => ({
				order,
				customer: byId.get(order.customer_id) ?? null,
				paidTotal: paidById.get(order.id) ?? order.paid_total
			}))
			.sort((a, b) => compareOrders(a.order, b.order, reference));
	});
}

/** Live detail for one order: customer, lines, payments and product names. */
export function watchOrderDetail(orderId: string) {
	return liveQuery<OrderDetailResult>(async () => {
		const order = await ordersTable.get(orderId);
		if (!order) return { state: 'missing' };
		if (order.deleted_at) return { state: 'deleted' };

		const [customer, lines, payments, products] = await Promise.all([
			customersTable.get(order.customer_id),
			orderLinesTable.where('order_id').equals(orderId).toArray(),
			paymentsTable.where('order_id').equals(orderId).toArray(),
			productsTable.toArray()
		]);

		const detail: OrderDetail = {
			order,
			customer: customer ?? null,
			lines: lines
				.filter((line) => !line.deleted_at)
				.sort((a, b) => a.created_at.localeCompare(b.created_at)),
			payments: payments.sort((a, b) => a.paid_at.localeCompare(b.paid_at)),
			productNames: new Map(products.map((product) => [product.id, product.name]))
		};
		return { state: 'ok', detail };
	});
}

/** Active customers with their order count, for the customer management screen. */
export function watchCustomersOverview() {
	return liveQuery<CustomerOverview[]>(async () => {
		const [customers, orders] = await Promise.all([
			customersTable.toArray(),
			ordersTable.toArray()
		]);

		const counts = new Map<string, number>();
		for (const order of orders) {
			if (order.deleted_at) continue;
			counts.set(order.customer_id, (counts.get(order.customer_id) ?? 0) + 1);
		}

		return customers
			.filter((customer) => !customer.deleted_at)
			.map((customer) => ({ customer, orderCount: counts.get(customer.id) ?? 0 }))
			.sort((a, b) => a.customer.name.localeCompare(b.customer.name));
	});
}

/** Customers and products available for the "new order" form. */
export function watchOrderFormData() {
	return liveQuery(async () => {
		const [customers, products] = await Promise.all([
			customersTable.toArray(),
			productsTable.toArray()
		]);
		return {
			customers: customers
				.filter((customer) => !customer.deleted_at)
				.sort((a, b) => a.name.localeCompare(b.name)),
			products: products
				.filter((product) => product.active && !product.deleted_at)
				.sort((a, b) => a.name.localeCompare(b.name))
		};
	});
}

/** Number of local mutations still waiting to reach Supabase. */
export function watchPendingSyncCount() {
	return liveQuery(() =>
		db.sync_queue.where('status').anyOf(['pending', 'in_flight', 'failed']).count()
	);
}

/**
 * Record a payment. Safe offline: the row is written locally and queued; the
 * server trigger recomputes `orders.paid_total` when it arrives.
 */
export async function recordPayment(input: {
	orderId: string;
	amount: number;
	method: PaymentMethod;
	reference?: string;
	recordedBy: string | null;
}): Promise<PaymentRow> {
	const now = new Date().toISOString();
	const row: PaymentRow = {
		id: uuid(),
		order_id: input.orderId,
		amount: input.amount,
		method: input.method,
		paid_at: now,
		reference: input.reference?.trim() || null,
		recorded_by: input.recordedBy,
		deleted_at: null,
		created_at: now,
		updated_at: now
	};

	await paymentsTable.put(row);
	await enqueue({ entityId: row.id, table: 'payments', op: 'insert', payload: { ...row } });
	return row;
}

/**
 * Revoke every live collection of an order (soft delete).
 *
 * The rows stay for the audit trail and the change syncs to every device, so
 * the order falls back to unpaid everywhere.
 */
export async function revokeOrderPayments(orderId: string): Promise<void> {
	const rows = await paymentsTable.where('order_id').equals(orderId).toArray();
	const now = new Date().toISOString();

	for (const row of rows) {
		if (row.deleted_at) continue;
		await paymentsTable.update(row.id, { deleted_at: now, updated_at: now });

		// A failed insert can be replayed after this update and recreate the row
		// live, so the soft delete also rides inside that insert when it is queued.
		const pendingInsert = await db.sync_queue
			.where('entityId')
			.equals(row.id)
			.and(
				(entry) => entry.table === 'payments' && entry.op === 'insert' && entry.status !== 'done'
			)
			.first();
		if (pendingInsert?.id !== undefined) {
			await db.sync_queue.update(pendingInsert.id, {
				payload: { ...pendingInsert.payload, deleted_at: now }
			});
		}

		await enqueue({
			entityId: row.id,
			table: 'payments',
			op: 'update',
			payload: { deleted_at: now }
		});
	}
}
