import { describe, expect, it } from 'vitest';
import {
	deliveryUrgency,
	isKitchenActive,
	isOpenOrder,
	pendingAmount,
	summarizeOrders,
	summarizePaymentsForDay,
	type DashboardOrder
} from '#lib/domain/dashboard/summary.js';

const REFERENCE = '2026-11-25';

function order(overrides: Partial<DashboardOrder> = {}): DashboardOrder {
	return {
		status: 'confirmed',
		deliveryDate: REFERENCE,
		total: 1000,
		paidTotal: 0,
		deletedAt: null,
		...overrides
	};
}

describe('dashboard summary', () => {
	it('treats delivered, cancelled, deleted and fully paid orders as closed', () => {
		expect(isOpenOrder(order())).toBe(true);
		expect(isOpenOrder(order({ status: 'in_production' }))).toBe(true);
		expect(isOpenOrder(order({ status: 'delivered' }))).toBe(false);
		expect(isOpenOrder(order({ status: 'cancelled' }))).toBe(false);
		expect(isOpenOrder(order({ deletedAt: '2026-11-24T10:00:00Z' }))).toBe(false);
		expect(isOpenOrder(order({ total: 1000, paidTotal: 1000 }))).toBe(false);
	});

	it('only considers confirmed, in production and ready as kitchen work', () => {
		expect(isKitchenActive('confirmed')).toBe(true);
		expect(isKitchenActive('in_production')).toBe(true);
		expect(isKitchenActive('ready')).toBe(true);
		expect(isKitchenActive('draft')).toBe(false);
		expect(isKitchenActive('delivered')).toBe(false);
		expect(isKitchenActive('cancelled')).toBe(false);
	});

	it('never reports a negative debt or one on a cancelled order', () => {
		expect(pendingAmount(order({ total: 1500, paidTotal: 400 }))).toBe(1100);
		// Overpaid: the shop owes the customer, not the other way round.
		expect(pendingAmount(order({ total: 1500, paidTotal: 2000 }))).toBe(0);
		expect(pendingAmount(order({ status: 'cancelled' }))).toBe(0);
	});

	it('summarizes today, late, kitchen and money in one pass', () => {
		const summary = summarizeOrders(
			[
				// Today, still to bake, half paid.
				order({ total: 2000, paidTotal: 500 }),
				// Today and already delivered: part of today's work.
				order({ status: 'delivered', total: 1000, paidTotal: 1000 }),
				// Late for two days, packed and waiting.
				order({ status: 'ready', deliveryDate: '2026-11-23', total: 3000 }),
				// Future work, still to confirm.
				order({ status: 'confirmed', deliveryDate: '2026-11-28', total: 700 }),
				// Deleted and cancelled must not pollute any figure.
				order({ deletedAt: '2026-11-24T10:00:00Z', total: 9999 }),
				order({ status: 'cancelled', total: 8888 })
			],
			REFERENCE
		);

		expect(summary).toEqual({
			dueToday: 2,
			deliveredToday: 1,
			overdue: 1,
			orderCount: 4,
			pendingOrders: 3,
			pendingAmount: 5200,
			inKitchen: 3,
			ready: 1,
			nextDelivery: '2026-11-28'
		});
	});

	it('counts a delivery as soon as it is marked delivered', () => {
		const before = summarizeOrders([order({ total: 2000 })], REFERENCE);
		expect(before.deliveredToday).toBe(0);
		expect(before.dueToday).toBe(1);

		const after = summarizeOrders([order({ status: 'delivered', total: 2000 })], REFERENCE);
		expect(after.deliveredToday).toBe(1);
		expect(after.dueToday).toBe(1);
		expect(after.pendingOrders).toBe(1);
	});

	it('stops counting an order as owing money once it is paid', () => {
		const before = summarizeOrders([order({ total: 2000, paidTotal: 500 })], REFERENCE);
		expect(before.pendingAmount).toBe(1500);
		expect(before.pendingOrders).toBe(1);

		const after = summarizeOrders([order({ total: 2000, paidTotal: 2000 })], REFERENCE);
		expect(after.pendingAmount).toBe(0);
		expect(after.pendingOrders).toBe(0);
	});

	it('has no next delivery when everything is for today or in the past', () => {
		const summary = summarizeOrders([order(), order({ deliveryDate: '2026-11-20' })], REFERENCE);
		expect(summary.nextDelivery).toBeNull();
		expect(summary.dueToday).toBe(1);
		expect(summary.overdue).toBe(1);
	});

	it('ranks how urgently an open order needs attention', () => {
		expect(deliveryUrgency(order({ deliveryDate: '2026-11-24' }), REFERENCE)).toBe('late');
		expect(deliveryUrgency(order({ deliveryDate: REFERENCE }), REFERENCE)).toBe('today');
		expect(
			deliveryUrgency(order({ status: 'in_production', deliveryDate: '2026-11-27' }), REFERENCE)
		).toBe('soon');
		expect(deliveryUrgency(order({ status: 'draft', deliveryDate: '2026-11-27' }), REFERENCE)).toBe(
			'later'
		);
	});

	it('sums only today active payments in local time', () => {
		const result = summarizePaymentsForDay(
			[
				{ amount: 1500, paidAt: `${REFERENCE}T09:15:00`, orderActive: true },
				{ amount: 2500, paidAt: `${REFERENCE}T18:30:00`, orderActive: true },
				{ amount: 900, paidAt: `${REFERENCE}T12:00:00`, orderActive: false },
				{ amount: 3000, paidAt: '2026-11-24T20:00:00', orderActive: true }
			],
			REFERENCE
		);

		expect(result).toEqual({ collectedToday: 4000, collectedTodayCount: 2 });
	});
});
