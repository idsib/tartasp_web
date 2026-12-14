import { toIsoDate } from '#lib/core/dates.js';
import type { OrderStatus } from '../orders/order.js';

/**
 * Home screen rules.
 *
 * The dashboard answers three questions before the first coffee: what has to
 * leave the oven today, who still owes money, and what is about to run out.
 * These are pure predicates over rows the sync engine already cached, so the
 * screen stays a view and the rules stay testable without Dexie or a network.
 */

/** The slice of an order the summary needs, in domain (camelCase) shape. */
export type DashboardOrder = {
	status: OrderStatus;
	/** Requested delivery date (`yyyy-mm-dd`, bakery local time). */
	deliveryDate: string;
	total: number;
	paidTotal: number;
	deletedAt: string | null;
};

/** Orders the kitchen still has to bake, pack or hand over. */
export function isKitchenActive(status: OrderStatus): boolean {
	return status === 'confirmed' || status === 'in_production' || status === 'ready';
}

/**
 * Money still to collect for one order.
 *
 * A cancelled order owes nothing (it was never going to happen) and an
 * overpayment is not a debt, so the result never goes below zero.
 */
export function pendingAmount(order: DashboardOrder): number {
	if (order.deletedAt !== null || order.status === 'cancelled') return 0;
	return Math.max(0, order.total - order.paidTotal);
}

export type OrderSummary = {
	/** Live orders, i.e. neither deleted nor cancelled. */
	orderCount: number;
	/** Live orders that still owe money. */
	pendingOrders: number;
	/** Outstanding money across every live order, in minor units. */
	pendingAmount: number;
};

/** Aggregate the order list into the money figures the home screen shows. */
export function summarizeOrders(orders: readonly DashboardOrder[]): OrderSummary {
	let orderCount = 0;
	let pendingOrders = 0;
	let pending = 0;

	for (const order of orders) {
		if (order.deletedAt !== null || order.status === 'cancelled') continue;

		orderCount += 1;

		const owed = pendingAmount(order);
		pending += owed;
		if (owed > 0) pendingOrders += 1;
	}

	return { orderCount, pendingOrders, pendingAmount: pending };
}

/** Live orders whose delivery date is `reference` (`yyyy-mm-dd`). */
export function selectOrdersForDay<
	T extends Pick<DashboardOrder, 'status' | 'deliveryDate' | 'deletedAt'>
>(orders: readonly T[], reference: string): T[] {
	return orders.filter(
		(order) =>
			order.deletedAt === null && order.status !== 'cancelled' && order.deliveryDate === reference
	);
}

/**
 * How urgently an open order needs attention, used to pick the badge the list
 * shows. Kept separate from the date formatting so the rule is shared.
 */
export function deliveryUrgency(
	order: Pick<DashboardOrder, 'status' | 'deliveryDate' | 'deletedAt'>,
	reference: string
): 'late' | 'today' | 'soon' | 'later' {
	if (order.deliveryDate < reference) return 'late';
	if (order.deliveryDate === reference) return 'today';
	if (isKitchenActive(order.status)) return 'soon';
	return 'later';
}

export type DashboardPayment = {
	amount: number;
	paidAt: string;
	orderActive?: boolean;
	deleted?: boolean;
};

/**
 * Total money collected on `reference` (`yyyy-mm-dd`, bakery local time).
 *
 * Payments are compared in local calendar days so late-evening sales never
 * drift into tomorrow under UTC.
 */
export function summarizePaymentsForDay(
	payments: readonly DashboardPayment[],
	reference: string
): { collectedToday: number; collectedTodayCount: number } {
	let collectedToday = 0;
	let collectedTodayCount = 0;

	for (const payment of payments) {
		if (payment.orderActive === false || payment.deleted === true || payment.amount <= 0) continue;
		const parsed = new Date(payment.paidAt);
		if (Number.isNaN(parsed.getTime())) continue;
		if (toIsoDate(parsed) !== reference) continue;

		collectedToday += payment.amount;
		collectedTodayCount += 1;
	}

	return { collectedToday, collectedTodayCount };
}
