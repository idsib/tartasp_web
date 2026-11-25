import type { EntityId, IsoDate, IsoTimestamp, SyncedEntity } from '../shared/entities.js';

/**
 * Orders domain: what the customer asked for and where it stands.
 *
 * The status machine is deliberately explicit. Every transition is a named
 * predicate so the UI can render "what actions are possible" without
 * duplicating the rules, and the server can reject illegal transitions
 * with the same logic.
 */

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

/**
 * Allowed status transitions. Enforced by `canTransition` below and mirrored
 * by a PostgreSQL constraint in the orders migration, so the rule holds even
 * if a request bypasses the application layer.
 */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
	draft: ['confirmed', 'cancelled'],
	confirmed: ['in_production', 'ready', 'cancelled'],
	in_production: ['ready', 'cancelled'],
	ready: ['delivered', 'cancelled'],
	delivered: [],
	cancelled: []
};

/** Business rule: may an order move from `from` to `to`? */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
	return TRANSITIONS[from].includes(to);
}

/** All statuses reachable from `from` (used to render available actions). */
export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
	return TRANSITIONS[from];
}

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

/** Business rule: may the order be cancelled? */
export function isCancellable(order: Pick<Order, 'status' | 'deliveredAt'>): boolean {
	if (order.status === 'delivered') return false;
	if (order.status === 'cancelled') return false;
	// Once dispatched to the customer, only a manual override in the UI.
	if (order.deliveredAt) return false;
	return true;
}

/** Optional delivery timestamp, populated on transition to `delivered`. */
export type OrderDelivery = { deliveredAt: IsoTimestamp | null };

/** Named transitions the UI can offer as actions. */
export const DELIVER_ORDER = 'delivered' as const;
