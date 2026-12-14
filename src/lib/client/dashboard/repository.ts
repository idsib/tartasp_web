import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { today } from '#lib/core/dates.js';
import {
	selectOrdersForDay,
	summarizeOrders,
	summarizePaymentsForDay,
	type DashboardOrder,
	type OrderSummary
} from '#lib/domain/dashboard/summary.js';
import { summarizeMonthFinances, type FinancePayment } from '#lib/domain/expenses/expense.js';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';
import { toFinanceExpense, type ExpenseRow } from '#lib/client/expenses/repository.js';
import type { CustomerRow, OrderRow, PaymentRow } from '#lib/client/orders/repository.js';

/**
 * Dashboard repository (browser only).
 *
 * One `liveQuery` over the tables the home screen needs, so the figures move
 * with reality: a new order or a payment shows up as soon as the sync engine
 * writes it into Dexie — with or without network.
 */

/** One order to deliver today, with what the shop floor needs to see. */
export type DashboardDayOrder = {
	id: string;
	code: string;
	customerName: string;
	deliverySlot: string | null;
	total: number;
	paidTotal: number;
};

export type DashboardSnapshot = {
	summary: OrderSummary;
	/** Total money collected today (in minor units, bakery local time). */
	collectedToday: number;
	/** Number of payments recorded today. */
	collectedTodayCount: number;
	/** Money spent in the current month (minor units). */
	monthSpent: number;
	/** Money collected in the current month (minor units). */
	monthCollected: number;
	/** Collected minus spent for the current month. */
	monthProfit: number;
	/** Number of expenses recorded in the current month. */
	monthExpenseCount: number;
	/** Live orders to deliver today, earliest slot first. */
	todaysOrders: DashboardDayOrder[];
};

const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const paymentsTable = db.payments as unknown as EntityTable<PaymentRow, 'id'>;
const expensesTable = db.expenses as unknown as EntityTable<ExpenseRow, 'id'>;
const customersTable = db.customers as unknown as EntityTable<CustomerRow, 'id'>;

function toDomainOrder(order: OrderRow, paidTotal: number): DashboardOrder {
	return {
		status: order.status,
		deliveryDate: order.delivery_date,
		total: order.total,
		paidTotal,
		deletedAt: order.deleted_at
	};
}

/** Worst stock first: the further below the minimum, the higher it climbs. */
export function watchDashboard() {
	return liveQuery<DashboardSnapshot>(async () => {
		const [orders, payments, expenses, customers] = await Promise.all([
			ordersTable.toArray(),
			paymentsTable.toArray(),
			expensesTable.toArray(),
			customersTable.toArray()
		]);

		const reference = today();
		const paidById = paidTotalsByOrder(payments, (payment) => payment.order_id);
		const paidTotalOf = (order: OrderRow): number => paidById.get(order.id) ?? order.paid_total;
		const liveOrders = orders.filter((order) => order.deleted_at === null);
		const activeOrderIds = new Set(
			liveOrders.filter((order) => order.status !== 'cancelled').map((order) => order.id)
		);
		const liveExpenses = expenses.filter((expense) => !expense.deleted_at);

		const { collectedToday, collectedTodayCount } = summarizePaymentsForDay(
			payments.map((payment) => ({
				amount: payment.amount,
				paidAt: payment.paid_at,
				orderActive: activeOrderIds.has(payment.order_id),
				deleted: Boolean(payment.deleted_at)
			})),
			reference
		);

		const financeOrders = liveOrders.map((order) => ({
			id: order.id,
			status: order.status,
			deliveryDate: order.delivery_date,
			total: order.total,
			paidTotal: paidTotalOf(order),
			deletedAt: order.deleted_at
		}));
		const financePayments: FinancePayment[] = payments.map((payment) => ({
			id: payment.id,
			orderId: payment.order_id,
			amount: payment.amount,
			paidAt: payment.paid_at,
			deletedAt: payment.deleted_at
		}));
		const financeExpenses = liveExpenses.map(toFinanceExpense);
		const currentMonth = summarizeMonthFinances(
			financeOrders,
			financePayments,
			financeExpenses,
			Number.parseInt(reference.slice(0, 4), 10),
			Number.parseInt(reference.slice(5, 7), 10)
		);

		const customersById = new Map(customers.map((customer) => [customer.id, customer.name]));
		const ordersById = new Map(liveOrders.map((order) => [order.id, order]));
		const todaysOrders = selectOrdersForDay(financeOrders, reference)
			.map<DashboardDayOrder>((order) => {
				const row = ordersById.get(order.id);
				return {
					id: order.id,
					code: row?.code ?? '',
					customerName: customersById.get(row?.customer_id ?? '') ?? 'Cliente',
					deliverySlot: row?.delivery_slot ?? null,
					total: order.total,
					paidTotal: order.paidTotal
				};
			})
			.sort(
				(a, b) =>
					(a.deliverySlot ?? '~').localeCompare(b.deliverySlot ?? '~') ||
					a.customerName.localeCompare(b.customerName)
			);

		return {
			summary: summarizeOrders(orders.map((order) => toDomainOrder(order, paidTotalOf(order)))),
			collectedToday,
			collectedTodayCount,
			monthSpent: currentMonth.totalSpent,
			monthCollected: currentMonth.totalCollected,
			monthProfit: currentMonth.profit,
			monthExpenseCount: currentMonth.expenseCount,
			todaysOrders
		};
	});
}
