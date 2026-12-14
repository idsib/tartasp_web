import type { EntityId, IsoDate, SyncedEntity } from '../shared/entities.js';
import type { OrderStatus } from '../orders/order.js';

/**
 * Expenses and monthly financial calculations (pure domain, no I/O).
 *
 * Monetary values are integer minor units (cents, EUR).
 * Sold and pending are grouped by delivery date; collections are grouped by
 * payment date, so profit is true cash basis (money in minus money out).
 */

export type Expense = SyncedEntity & {
	supplierName: string;
	/** Total purchase amount in minor units (cents). */
	amount: number;
	/** Purchase date (`yyyy-mm-dd`, bakery local time). */
	purchasedAt: IsoDate;
	createdBy: EntityId | null;
};

export type FinanceOrder = {
	id: string;
	status: OrderStatus;
	deliveryDate: IsoDate;
	total: number;
	paidTotal: number;
	deletedAt: string | null;
};

export type FinanceExpense = {
	id: string;
	supplierName: string;
	amount: number;
	purchasedAt: IsoDate;
	createdAt: string;
	deletedAt: string | null;
};

export type FinancePayment = {
	id: string;
	orderId: string;
	amount: number;
	/** ISO timestamp of the collection. */
	paidAt: string;
	deletedAt: string | null;
};

export type MonthlyFinanceSummary = {
	year: number;
	month: number;
	yearMonth: string;
	orderCount: number;
	expenseCount: number;
	/** Sum of all active orders in the month (paid + pending). */
	totalSold: number;
	/** Money actually collected during the month, by payment date. */
	totalCollected: number;
	/** Money still pending collection across those orders. */
	totalPending: number;
	/** Sum of expenses whose purchase date falls in the month. */
	totalSpent: number;
	/** `totalCollected - totalSpent`: cash basis, so unpaid orders do not inflate it. */
	profit: number;
};

export type ExpenseFilter = {
	year: number | 'all';
	month: number | 'all';
	supplier: string | 'all';
};

/** Format `YYYY-MM` prefix for a 1-based month (1..12). */
export function yearMonthKey(year: number, month: number): string {
	return `${year}-${String(month).padStart(2, '0')}`;
}

function emptyMonthlySummary(year: number, month: number): MonthlyFinanceSummary {
	return {
		year,
		month,
		yearMonth: yearMonthKey(year, month),
		orderCount: 0,
		expenseCount: 0,
		totalSold: 0,
		totalCollected: 0,
		totalPending: 0,
		totalSpent: 0,
		profit: 0
	};
}

/**
 * Aggregate orders and expenses into monthly buckets for a single year.
 * Deduplicates by `id` and excludes cancelled/deleted orders and deleted expenses.
 */
export function summarizeYearFinances(
	orders: readonly FinanceOrder[],
	payments: readonly FinancePayment[],
	expenses: readonly FinanceExpense[],
	year: number
): MonthlyFinanceSummary[] {
	const months = Array.from({ length: 12 }, (_, index) => emptyMonthlySummary(year, index + 1));
	const yearPrefix = `${year}-`;
	const liveOrderIds = new Set(
		orders
			.filter((order) => order.deletedAt === null && order.status !== 'cancelled')
			.map((order) => order.id)
	);

	const seenOrders = new Set<string>();
	for (const order of orders) {
		if (order.deletedAt !== null || order.status === 'cancelled') continue;
		if (!order.deliveryDate.startsWith(yearPrefix)) continue;
		if (seenOrders.has(order.id)) continue;
		seenOrders.add(order.id);

		const monthNumber = Number.parseInt(order.deliveryDate.slice(5, 7), 10);
		const bucket = months[monthNumber - 1];
		if (!bucket) continue;

		const total = Math.max(0, order.total);
		const paid = Math.max(0, order.paidTotal);
		bucket.orderCount += 1;
		bucket.totalSold += total;
		bucket.totalPending += Math.max(0, total - paid);
	}

	const seenPayments = new Set<string>();
	for (const payment of payments) {
		if (payment.deletedAt !== null || !liveOrderIds.has(payment.orderId)) continue;
		if (!payment.paidAt.startsWith(yearPrefix)) continue;
		if (seenPayments.has(payment.id)) continue;
		seenPayments.add(payment.id);

		const monthNumber = Number.parseInt(payment.paidAt.slice(5, 7), 10);
		const bucket = months[monthNumber - 1];
		if (!bucket) continue;

		bucket.totalCollected += Math.max(0, payment.amount);
	}

	const seenExpenses = new Set<string>();
	for (const expense of expenses) {
		if (expense.deletedAt !== null) continue;
		if (!expense.purchasedAt.startsWith(yearPrefix)) continue;
		if (seenExpenses.has(expense.id)) continue;
		seenExpenses.add(expense.id);

		const monthNumber = Number.parseInt(expense.purchasedAt.slice(5, 7), 10);
		const bucket = months[monthNumber - 1];
		if (!bucket) continue;

		bucket.expenseCount += 1;
		bucket.totalSpent += Math.max(0, expense.amount);
	}

	for (const bucket of months) {
		bucket.profit = bucket.totalCollected - bucket.totalSpent;
	}

	return months;
}

/** Financial summary for a single `(year, month)` pair (1-based month). */
export function summarizeMonthFinances(
	orders: readonly FinanceOrder[],
	payments: readonly FinancePayment[],
	expenses: readonly FinanceExpense[],
	year: number,
	month: number
): MonthlyFinanceSummary {
	const months = summarizeYearFinances(orders, payments, expenses, year);
	return months[month - 1] ?? emptyMonthlySummary(year, month);
}

/** Filter and sort expenses newest-first, removing deleted rows and duplicates. */
export function filterExpenses<T extends FinanceExpense>(
	expenses: readonly T[],
	filter: ExpenseFilter
): T[] {
	const yearPrefix = filter.year === 'all' ? null : `${filter.year}-`;
	const monthPart = filter.month === 'all' ? null : String(filter.month).padStart(2, '0');
	const supplierNeedle = filter.supplier === 'all' ? null : filter.supplier.trim().toLowerCase();

	const seen = new Set<string>();
	const result: T[] = [];

	for (const expense of expenses) {
		if (expense.deletedAt !== null) continue;
		if (seen.has(expense.id)) continue;
		seen.add(expense.id);

		if (yearPrefix && !expense.purchasedAt.startsWith(yearPrefix)) continue;
		if (monthPart && expense.purchasedAt.slice(5, 7) !== monthPart) continue;
		if (supplierNeedle && expense.supplierName.trim().toLowerCase() !== supplierNeedle) continue;

		result.push(expense);
	}

	return result.sort((a, b) => {
		const byPurchase = b.purchasedAt.localeCompare(a.purchasedAt);
		if (byPurchase !== 0) return byPurchase;
		return b.createdAt.localeCompare(a.createdAt);
	});
}

/** Sorted descending years present in real orders/expenses, always including `referenceYear`. */
export function extractAvailableYears(
	orders: readonly Pick<FinanceOrder, 'deliveryDate' | 'status' | 'deletedAt'>[],
	expenses: readonly Pick<FinanceExpense, 'purchasedAt' | 'deletedAt'>[],
	referenceYear: number
): number[] {
	const years = new Set<number>([referenceYear]);

	for (const order of orders) {
		if (order.deletedAt !== null || order.status === 'cancelled') continue;
		const parsed = Number.parseInt(order.deliveryDate.slice(0, 4), 10);
		if (Number.isInteger(parsed) && parsed > 1900) years.add(parsed);
	}

	for (const expense of expenses) {
		if (expense.deletedAt !== null) continue;
		const parsed = Number.parseInt(expense.purchasedAt.slice(0, 4), 10);
		if (Number.isInteger(parsed) && parsed > 1900) years.add(parsed);
	}

	return Array.from(years).sort((a, b) => b - a);
}

/** Unique supplier names sorted alphabetically, deduplicated case-insensitively. */
export function extractSuppliers(
	expenses: readonly Pick<FinanceExpense, 'supplierName' | 'deletedAt'>[]
): string[] {
	const byKey = new Map<string, string>();
	for (const expense of expenses) {
		if (expense.deletedAt !== null) continue;
		const trimmed = expense.supplierName.trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (!byKey.has(key)) byKey.set(key, trimmed);
	}
	return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, 'es'));
}
