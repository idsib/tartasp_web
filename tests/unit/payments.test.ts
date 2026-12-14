import { describe, expect, it } from 'vitest';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';

type Row = { order_id: string; amount: number; deleted_at?: string | null };

const orderIdOf = (payment: Row) => payment.order_id;

describe('paid totals by order', () => {
	it('adds every payment of the same order', () => {
		const totals = paidTotalsByOrder(
			[
				{ order_id: 'a', amount: 500 },
				{ order_id: 'b', amount: 1200 },
				{ order_id: 'a', amount: 700 }
			],
			orderIdOf
		);

		expect(totals.get('a')).toBe(1200);
		expect(totals.get('b')).toBe(1200);
	});

	it('leaves an order out when it has no payments yet', () => {
		const totals = paidTotalsByOrder([{ order_id: 'a', amount: 500 }], orderIdOf);
		expect(totals.has('b')).toBe(false);
	});

	it('ignores revoked payments but keeps the order at zero', () => {
		const totals = paidTotalsByOrder(
			[
				{ order_id: 'a', amount: 500, deleted_at: null },
				{ order_id: 'a', amount: 700, deleted_at: '2026-12-13T10:00:00Z' }
			],
			orderIdOf
		);
		expect(totals.get('a')).toBe(500);

		const revoked = paidTotalsByOrder(
			[{ order_id: 'b', amount: 700, deleted_at: '2026-12-13T10:00:00Z' }],
			orderIdOf
		);
		expect(revoked.get('b')).toBe(0);
	});
});
