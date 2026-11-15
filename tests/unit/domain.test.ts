import { describe, expect, it } from 'vitest';
import {
	weightedAverageCost,
	stockState,
	consumableQuantity
} from '#lib/domain/inventory/stock.js';
import { computeLineTotal, canTransition, computeOrderTotals } from '#lib/domain/orders/order.js';
import { workedHours, overtimeHours } from '#lib/domain/workers/staff.js';
import { productionShortfalls } from '#lib/domain/production/production.js';

describe('inventory', () => {
	it('updates the weighted average cost after a receipt', () => {
		// 5 kg @ 300 c/kg in stock, receive 5 kg @ 400 c/kg -> 350 c/kg
		expect(weightedAverageCost(300, 5, 400, 5)).toBe(350);
		// Receiving into empty stock simply adopts the incoming cost
		expect(weightedAverageCost(300, 0, 400, 5)).toBe(400);
		// Receiving nothing changes nothing
		expect(weightedAverageCost(300, 5, 400, 0)).toBe(300);
	});

	it('reports the available stock, not the raw balance', () => {
		expect(stockState({ onHand: 10, reserved: 3 })).toEqual({
			balance: 10,
			reserved: 3,
			available: 7
		});
	});

	it('refuses to consume more than is available', () => {
		const state = { balance: 10, reserved: 8, available: 2 };
		expect(consumableQuantity(state, 3)).toBeNull();
		expect(consumableQuantity(state, 2)).toBe(2);
		expect(consumableQuantity(state, -1)).toBeNull();
	});
});

describe('orders', () => {
	it('computes the line total with a discount', () => {
		expect(computeLineTotal({ unitPrice: 1000, quantity: 3, discountPercent: 0 })).toBe(3000);
		expect(computeLineTotal({ unitPrice: 1000, quantity: 3, discountPercent: 10 })).toBe(2700);
		// Clamp out-of-range discounts
		expect(computeLineTotal({ unitPrice: 1000, quantity: 1, discountPercent: 150 })).toBe(0);
	});

	it('derives order totals from the lines', () => {
		const totals = computeOrderTotals([{ lineTotal: 1000 }, { lineTotal: 2000 }], 10);
		expect(totals).toEqual({ subtotal: 3000, taxTotal: 300, total: 3300 });
	});

	it('allows only legal status transitions', () => {
		expect(canTransition('draft', 'confirmed')).toBe(true);
		expect(canTransition('draft', 'delivered')).toBe(false);
		expect(canTransition('delivered', 'confirmed')).toBe(false);
		expect(canTransition('ready', 'delivered')).toBe(true);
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

describe('production', () => {
	it('lists exactly what is missing, per ingredient', () => {
		const demand = [
			{ ingredientId: 'a', quantity: 5, unit: 'kg' as const },
			{ ingredientId: 'b', quantity: 2, unit: 'kg' as const }
		];
		const balances = [
			{ ingredientId: 'a', onHand: 3, reserved: 0 },
			{ ingredientId: 'b', onHand: 2, reserved: 1 }
		];

		expect(productionShortfalls(demand, balances)).toEqual([
			{ ingredientId: 'a', requested: 5, available: 3, unit: 'kg' },
			// 2 requested, but only 2 - 1 (reserved) = 1 available.
			{ ingredientId: 'b', requested: 2, available: 1, unit: 'kg' }
		]);
	});
});
