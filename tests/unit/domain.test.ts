import { describe, expect, it } from 'vitest';
import { computeLineTotal, computeOrderTotals, isSettled } from '#lib/domain/orders/order.js';
import { workedHours, overtimeHours } from '#lib/domain/workers/staff.js';

describe('orders', () => {
	it('computes the line total with a discount', () => {
		expect(computeLineTotal({ unitPrice: 1000, quantity: 3, discountPercent: 0 })).toBe(3000);
		expect(computeLineTotal({ unitPrice: 1000, quantity: 3, discountPercent: 10 })).toBe(2700);
		// Clamp out-of-range discounts
		expect(computeLineTotal({ unitPrice: 1000, quantity: 1, discountPercent: 150 })).toBe(0);
	});

	it('derives order totals from the lines, without IVA', () => {
		const totals = computeOrderTotals([{ lineTotal: 1000 }, { lineTotal: 2000 }]);
		expect(totals).toEqual({ subtotal: 3000, total: 3000 });
	});

	it('derives whether an order is paid from its totals', () => {
		expect(isSettled({ total: 2000, paidTotal: 0 })).toBe(false);
		expect(isSettled({ total: 2000, paidTotal: 2000 })).toBe(true);
		expect(isSettled({ total: 2000, paidTotal: 2500 })).toBe(true);
	});
});

describe('workers', () => {
	it('computes worked hours from wall-clock times, minus the break', () => {
		expect(workedHours({ startedAt: '09:00', endedAt: '17:00', breakMinutes: 30 })).toBe(7.5);
		// Overnight shifts are entered as two rows, not negative numbers
		expect(workedHours({ startedAt: '17:00', endedAt: '09:00', breakMinutes: 0 })).toBeNull();
	});

	it('rounds overtime to 15-minute increments above the daily threshold', () => {
		expect(overtimeHours(8)).toBe(0);
		expect(overtimeHours(8.25)).toBe(0.25);
		expect(overtimeHours(9.1)).toBe(1);
	});
});
