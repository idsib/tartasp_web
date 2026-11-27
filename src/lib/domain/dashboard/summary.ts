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

/** Orders still expecting work or payment: neither delivered, cancelled nor fully paid. */
export function isOpenOrder(order: DashboardOrder): boolean {
	if (order.deletedAt !== null || order.status === 'delivered' || order.status === 'cancelled') {
		return false;
	}
	return !(order.total > 0 && order.paidTotal >= order.total);
}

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
	/** Deliveries scheduled for today, whatever their status (done or not). */
	dueToday: number;
	/** Deliveries scheduled for today and already marked as delivered. */
	deliveredToday: number;
	/** Open deliveries whose day has already passed. */
	overdue: number;
	/** Live orders, i.e. neither deleted nor cancelled. */
	orderCount: number;
	/** Live orders that still owe money (delivered ones included). */
	pendingOrders: number;
	/** Outstanding money across every live order, in minor units. */
	pendingAmount: number;
	/** Orders in the kitchen pipeline (confirmed, in production or ready). */
	inKitchen: number;
	/** Orders packed and waiting to leave. */
	ready: number;
	/** Next delivery day still ahead of us, `null` when there is none. */
	nextDelivery: string | null;
};

/**
 * Aggregate the order list into the figures the home screen shows.
 *
 * `reference` is today's date in bakery-local time; it is passed in (instead
 * of read from the clock) so the behaviour is reproducible in tests.
 */
export function summarizeOrders(
	orders: readonly DashboardOrder[],
	reference: string
): OrderSummary {
	let dueToday = 0;
	let deliveredToday = 0;
	let overdue = 0;
	let orderCount = 0;
	let pendingOrders = 0;
	let pending = 0;
	let inKitchen = 0;
	let ready = 0;
	let nextDelivery: string | null = null;

	for (const order of orders) {
		if (order.deletedAt !== null || order.status === 'cancelled') continue;

		orderCount += 1;

		const owed = pendingAmount(order);
		pending += owed;
		if (owed > 0) pendingOrders += 1;

		if (order.deliveryDate === reference) {
			dueToday += 1;
			if (order.status === 'delivered') deliveredToday += 1;
		}

		if (!isOpenOrder(order)) continue;

		if (order.deliveryDate < reference) overdue += 1;
		if (isKitchenActive(order.status)) inKitchen += 1;
		if (order.status === 'ready') ready += 1;

		if (
			order.deliveryDate > reference &&
			(nextDelivery === null || order.deliveryDate < nextDelivery)
		) {
			nextDelivery = order.deliveryDate;
		}
	}

	return {
		dueToday,
		deliveredToday,
		overdue,
		orderCount,
		pendingOrders,
		pendingAmount: pending,
		inKitchen,
		ready,
		nextDelivery
	};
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
		if (payment.orderActive === false || payment.amount <= 0) continue;
		const parsed = new Date(payment.paidAt);
		if (Number.isNaN(parsed.getTime())) continue;
		if (toIsoDate(parsed) !== reference) continue;

		collectedToday += payment.amount;
		collectedTodayCount += 1;
	}

	return { collectedToday, collectedTodayCount };
}
