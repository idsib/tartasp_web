import { describe, expect, it } from 'vitest';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';

type Row = { order_id: string; amount: number };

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
});
