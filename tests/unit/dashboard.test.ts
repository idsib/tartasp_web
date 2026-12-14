import { describe, expect, it } from 'vitest';
import {
	deliveryUrgency,
	isKitchenActive,
	pendingAmount,
	selectOrdersForDay,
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

	it('counts live orders and money still owed', () => {
		const summary = summarizeOrders([
			order({ total: 2000, paidTotal: 500 }),
			order({ total: 1000, paidTotal: 1000 }),
			order({ total: 3000 }),
			order({ deletedAt: '2026-11-24T10:00:00Z', total: 9999 }),
			order({ status: 'cancelled', total: 8888 })
		]);

		expect(summary).toEqual({
			orderCount: 3,
			pendingOrders: 2,
			pendingAmount: 4500
		});
	});

	it('stops counting an order as owing money once it is paid', () => {
		const before = summarizeOrders([order({ total: 2000, paidTotal: 500 })]);
		expect(before.pendingAmount).toBe(1500);
		expect(before.pendingOrders).toBe(1);

		const after = summarizeOrders([order({ total: 2000, paidTotal: 2000 })]);
		expect(after.pendingAmount).toBe(0);
		expect(after.pendingOrders).toBe(0);
	});

	it('selects only live orders delivered on the reference day', () => {
		const selected = selectOrdersForDay(
			[
				order({ deliveryDate: REFERENCE }),
				order({ deliveryDate: '2026-11-24' }),
				order({ deletedAt: '2026-11-25T08:00:00Z' }),
				order({ status: 'cancelled' })
			],
			REFERENCE
		);

		expect(selected).toHaveLength(1);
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

	it('sums only today active, non-revoked payments in local time', () => {
		const result = summarizePaymentsForDay(
			[
				{ amount: 1500, paidAt: `${REFERENCE}T09:15:00`, orderActive: true },
				{ amount: 2500, paidAt: `${REFERENCE}T18:30:00`, orderActive: true },
				{ amount: 900, paidAt: `${REFERENCE}T12:00:00`, orderActive: false },
				{ amount: 700, paidAt: `${REFERENCE}T13:00:00`, orderActive: true, deleted: true },
				{ amount: 3000, paidAt: '2026-11-24T20:00:00', orderActive: true }
			],
			REFERENCE
		);

		expect(result).toEqual({ collectedToday: 4000, collectedTodayCount: 2 });
	});
});
