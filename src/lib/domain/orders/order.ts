import type { EntityId, IsoDate, IsoTimestamp, SyncedEntity } from '../shared/entities.js';

/**
 * Orders domain: what the customer asked for and whether it has been paid.
 *
 * The user-visible state is only the payment state, derived from
 * `paidTotal` vs `total`. `status` is a legacy database column kept for
 * historical rows and production prep; the app no longer moves it.
 */

// shortcut: `status` stays in the DB for historical rows and production prep;
// drop the column once a migration can rewrite those rows.
/** Legacy PostgreSQL enum values. Do not use them as UI states. */
export type OrderStatus =
	'draft' | 'confirmed' | 'in_production' | 'ready' | 'delivered' | 'cancelled';

export type Customer = SyncedEntity & {
	name: string;
	kind: 'individual' | 'company';
	email: string | null;
	phone: string | null;
	address: string | null;
	taxId: string | null;
	notes?: string;
};

export type OrderChannel = 'phone' | 'whatsapp' | 'web' | 'walk_in' | 'other';

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'credit';

export type Order = SyncedEntity & {
	code: string;
	customerId: EntityId;
	status: OrderStatus;
	channel: OrderChannel;
	/** Requested delivery date. */
	deliveryDate: IsoDate;
	/** Optional delivery slot, e.g. "10:00-12:00". */
	deliverySlot?: string;
	deliveryAddress: string | null;
	/** Deliverable notes the shop floor acts on ("sin gluten", "sin nata"). */
	notes?: string;
	/** Totals in minor units. Recomputed from lines, never edited directly. */
	subtotal: number;
	taxTotal: number;
	total: number;
	/** Amount already collected. */
	paidTotal: number;
	/** Populated when the order reaches `delivered`. */
	deliveredAt: IsoTimestamp | null;
	createdBy: EntityId | null;
};

export type OrderLine = SyncedEntity & {
	orderId: EntityId;
	/** Optional link to the catalog; one-off items have no product. */
	productId: EntityId | null;
	/** What was sold, as written on the ticket. */
	description: string;
	quantity: number;
	/** Unit price in minor units, frozen at order time. */
	unitPrice: number;
	/** Discount in percent applied to the line. */
	discountPercent: number;
	/** Net line total after discount, minor units. */
	lineTotal: number;
	/** Per-cake customisation ("feliz cumpleaños Ana"). */
	notes?: string;
};

export type Payment = SyncedEntity & {
	orderId: EntityId;
	amount: number;
	method: PaymentMethod;
	paidAt: IsoTimestamp;
	reference?: string;
	recordedBy: EntityId | null;
};

/** Business rule: is an order financially settled? */
export function isSettled(order: Pick<Order, 'total' | 'paidTotal'>): boolean {
	return order.paidTotal >= order.total;
}

/** Outstanding balance in minor units (can be negative for overpayment). */
export function outstandingBalance(order: Pick<Order, 'total' | 'paidTotal'>): number {
	return order.total - order.paidTotal;
}

/**
 * Business rule: line total with a discount, rounded to the cent.
 * The discount is applied to the line, not the order, so multi-line orders
 * keep per-product tax treatment correct.
 */
export function computeLineTotal(
	line: Pick<OrderLine, 'unitPrice' | 'quantity' | 'discountPercent'>
): number {
	const gross = line.unitPrice * Math.max(0, line.quantity);
	const discount = Math.max(0, Math.min(100, line.discountPercent));
	return Math.round(gross * (1 - discount / 100));
}

/**
 * Recompute order totals from its lines.
 *
 * Orders are quoted without IVA: the price the bakery gives the customer is
 * the final price, so `total` is the sum of the lines. The `tax_total` column
 * stays in the schema (zero) for historical rows and reports.
 */
export function computeOrderTotals(
	lines: readonly Pick<OrderLine, 'lineTotal'>[]
): Pick<Order, 'subtotal' | 'total'> {
	const subtotal = lines.reduce((sum, line) => sum + Math.max(0, line.lineTotal), 0);
	return { subtotal, total: subtotal };
}
