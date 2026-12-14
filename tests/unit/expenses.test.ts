import { describe, expect, it } from 'vitest';
import {
	extractAvailableYears,
	extractSuppliers,
	filterExpenses,
	summarizeMonthFinances,
	summarizeYearFinances,
	type FinanceExpense,
	type FinanceOrder,
	type FinancePayment
} from '#lib/domain/expenses/expense.js';
import { expenseFormSchema } from '#lib/schemas/expenses.js';

function order(overrides: Partial<FinanceOrder> = {}): FinanceOrder {
	return {
		id: 'ord-1',
		status: 'confirmed',
		deliveryDate: '2026-12-10',
		total: 5000,
		paidTotal: 0,
		deletedAt: null,
		...overrides
	};
}

function expense(overrides: Partial<FinanceExpense> = {}): FinanceExpense {
	return {
		id: 'exp-1',
		supplierName: 'Mercadona',
		amount: 1250,
		purchasedAt: '2026-12-05',
		createdAt: '2026-12-05T10:00:00Z',
		deletedAt: null,
		...overrides
	};
}

function payment(overrides: Partial<FinancePayment> = {}): FinancePayment {
	return {
		id: 'pay-1',
		orderId: 'ord-1',
		amount: 0,
		paidAt: '2026-12-10T10:00:00Z',
		deletedAt: null,
		...overrides
	};
}

describe('expenses and monthly finances', () => {
	it('counts unpaid and partially paid orders as revenue while excluding cancelled and deleted orders', () => {
		const orders: FinanceOrder[] = [
			// Pending collection in full (0 paid) — must count in Total vendido and Pendiente
			order({ id: 'o-pending', status: 'confirmed', total: 4500, paidTotal: 0 }),
			// Partially paid & delivered
			order({ id: 'o-partial', status: 'delivered', total: 3000, paidTotal: 1000 }),
			// Fully paid
			order({ id: 'o-paid', status: 'ready', total: 2500, paidTotal: 2500 }),
			// Cancelled — must be excluded
			order({ id: 'o-cancelled', status: 'cancelled', total: 9999, paidTotal: 0 }),
			// Soft deleted — must be excluded
			order({
				id: 'o-deleted',
				status: 'confirmed',
				total: 8888,
				deletedAt: '2026-12-11T09:00:00Z'
			}),
			// Different month — must not affect December
			order({ id: 'o-nov', deliveryDate: '2026-11-28', total: 7000, paidTotal: 7000 })
		];

		const expenses: FinanceExpense[] = [
			expense({ id: 'e-1', supplierName: 'Mercadona', amount: 1500, purchasedAt: '2026-12-02' }),
			expense({ id: 'e-2', supplierName: 'Makro', amount: 2500, purchasedAt: '2026-12-14' }),
			// Soft deleted — excluded
			expense({
				id: 'e-del',
				supplierName: 'Lidl',
				amount: 9999,
				purchasedAt: '2026-12-03',
				deletedAt: '2026-12-04T00:00:00Z'
			}),
			// Different month — excluded
			expense({ id: 'e-nov', supplierName: 'Makro', amount: 4000, purchasedAt: '2026-11-15' })
		];

		const payments: FinancePayment[] = [
			payment({ id: 'p-partial', orderId: 'o-partial', amount: 1000 }),
			payment({ id: 'p-paid', orderId: 'o-paid', amount: 2500 }),
			// Payments of cancelled/deleted orders never count.
			payment({ id: 'p-cancelled', orderId: 'o-cancelled', amount: 9999 }),
			payment({ id: 'p-deleted', orderId: 'o-deleted', amount: 8888 })
		];

		const dec = summarizeMonthFinances(orders, payments, expenses, 2026, 12);

		expect(dec).toEqual({
			year: 2026,
			month: 12,
			yearMonth: '2026-12',
			orderCount: 3,
			expenseCount: 2,
			totalSold: 10000, // 4500 + 3000 + 2500
			totalCollected: 3500, // 0 + 1000 + 2500
			totalPending: 6500, // 4500 + 2000 + 0
			totalSpent: 4000, // 1500 + 2500
			profit: -500 // 3500 cobrado - 4000 gastado
		});
	});

	it('avoids duplicates when the same order or expense id appears twice', () => {
		const orders = [
			order({ id: 'dup-o', total: 2000, paidTotal: 500 }),
			order({ id: 'dup-o', total: 2000, paidTotal: 500 })
		];
		const expenses = [expense({ id: 'dup-e', amount: 800 }), expense({ id: 'dup-e', amount: 800 })];

		const payments = [
			payment({ id: 'dup-p', orderId: 'dup-o', amount: 500 }),
			payment({ id: 'dup-p', orderId: 'dup-o', amount: 500 })
		];

		const summary = summarizeMonthFinances(orders, payments, expenses, 2026, 12);
		expect(summary.orderCount).toBe(1);
		expect(summary.totalSold).toBe(2000);
		expect(summary.expenseCount).toBe(1);
		expect(summary.totalSpent).toBe(800);
		expect(summary.profit).toBe(-300); // 500 cobrado - 800 gastado
	});

	it('computes negative profit when expenses exceed sales and aggregates 12 months', () => {
		const yearSummary = summarizeYearFinances(
			[order({ id: 'o-1', deliveryDate: '2026-01-10', total: 1000, paidTotal: 0 })],
			[],
			[expense({ id: 'e-1', purchasedAt: '2026-01-15', amount: 2500 })],
			2026
		);

		expect(yearSummary).toHaveLength(12);
		expect(yearSummary[0]?.totalSold).toBe(1000);
		expect(yearSummary[0]?.totalSpent).toBe(2500);
		expect(yearSummary[0]?.profit).toBe(-2500); // 0 cobrado - 2500 gastado
		expect(yearSummary[1]?.totalSold).toBe(0);
	});

	it('counts a collection in the month it was received, not when the order was delivered', () => {
		const orders = [
			order({ id: 'o-nov', deliveryDate: '2026-11-30', total: 7000, paidTotal: 7000 })
		];
		const payments = [
			payment({ id: 'p-dec', orderId: 'o-nov', amount: 7000, paidAt: '2026-12-02T09:00:00Z' })
		];

		const nov = summarizeMonthFinances(orders, payments, [], 2026, 11);
		const dec = summarizeMonthFinances(orders, payments, [], 2026, 12);

		expect(nov.totalSold).toBe(7000);
		expect(nov.totalCollected).toBe(0);
		expect(dec.totalSold).toBe(0);
		expect(dec.totalCollected).toBe(7000);
		expect(dec.profit).toBe(7000);
	});

	it('filters expenses by year, month, and supplier and extracts unique suppliers and years', () => {
		const list: FinanceExpense[] = [
			expense({ id: 'e-1', supplierName: 'Mercadona', purchasedAt: '2026-12-10', amount: 1200 }),
			expense({ id: 'e-2', supplierName: 'mercadona', purchasedAt: '2026-11-10', amount: 900 }),
			expense({ id: 'e-3', supplierName: 'Makro', purchasedAt: '2025-12-01', amount: 3000 }),
			expense({
				id: 'e-4',
				supplierName: 'Lidl',
				purchasedAt: '2026-12-05',
				deletedAt: '2026-12-06T00:00:00Z'
			})
		];

		expect(
			filterExpenses(list, { year: 2026, month: 'all', supplier: 'Mercadona' }).map((e) => e.id)
		).toEqual(['e-1', 'e-2']);

		expect(
			filterExpenses(list, { year: 2026, month: 12, supplier: 'all' }).map((e) => e.id)
		).toEqual(['e-1']);

		expect(
			filterExpenses(list, { year: 'all', month: 12, supplier: 'all' }).map((e) => e.id)
		).toEqual(['e-1', 'e-3']);

		expect(extractSuppliers(list)).toEqual(['Makro', 'Mercadona']);
		expect(extractAvailableYears([], list, 2026)).toEqual([2026, 2025]);
	});
});

describe('expense form schema', () => {
	it('parses valid Spanish euro amounts and trimmed supplier names', () => {
		const parsed = expenseFormSchema.safeParse({
			supplierName: '  Mercadona  ',
			amount: '42,50',
			purchasedAt: '2026-12-13'
		});

		expect(parsed.success).toBe(true);
		if (!parsed.success) return;
		expect(parsed.data).toEqual({
			supplierName: 'Mercadona',
			amount: 4250,
			purchasedAt: '2026-12-13'
		});
	});

	it('rejects empty supplier, zero/negative amount, and invalid date', () => {
		expect(
			expenseFormSchema.safeParse({
				supplierName: '   ',
				amount: '10',
				purchasedAt: '2026-12-13'
			}).success
		).toBe(false);

		expect(
			expenseFormSchema.safeParse({
				supplierName: 'Makro',
				amount: '0',
				purchasedAt: '2026-12-13'
			}).success
		).toBe(false);

		expect(
			expenseFormSchema.safeParse({
				supplierName: 'Makro',
				amount: '10,50',
				purchasedAt: '13-12-2026'
			}).success
		).toBe(false);
	});
});
