import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { enqueue } from '#lib/client/sync/engine.js';
import { uuid } from '#lib/core/ids.js';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';
import type { FinanceExpense, FinanceOrder, FinancePayment } from '#lib/domain/expenses/expense.js';
import type { OrderRow, PaymentRow } from '#lib/client/orders/repository.js';

/**
 * Expenses & finances repository (browser only).
 *
 * Watches orders, payments, and expenses in Dexie via `liveQuery` so monthly
 * revenue, collections, spending, and profit recalculate automatically whenever
 * any order or expense changes — online or offline.
 */

export type ExpenseRow = {
	id: string;
	supplier_name: string;
	amount: number;
	purchased_at: string;
	created_by: string | null;
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type FinancesSnapshot = {
	orders: FinanceOrder[];
	payments: FinancePayment[];
	expenses: FinanceExpense[];
};

const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const paymentsTable = db.payments as unknown as EntityTable<PaymentRow, 'id'>;
const expensesTable = db.expenses as unknown as EntityTable<ExpenseRow, 'id'>;

export function toFinanceExpense(row: ExpenseRow): FinanceExpense {
	return {
		id: row.id,
		supplierName: row.supplier_name,
		amount: row.amount,
		purchasedAt: row.purchased_at,
		createdAt: row.created_at,
		deletedAt: row.deleted_at
	};
}

export function watchFinances() {
	return liveQuery<FinancesSnapshot>(async () => {
		const [orders, payments, expenses] = await Promise.all([
			ordersTable.toArray(),
			paymentsTable.toArray(),
			expensesTable.toArray()
		]);

		const paidById = paidTotalsByOrder(payments, (payment) => payment.order_id);

		return {
			orders: orders.map<FinanceOrder>((order) => ({
				id: order.id,
				status: order.status,
				deliveryDate: order.delivery_date,
				total: order.total,
				paidTotal: paidById.get(order.id) ?? order.paid_total,
				deletedAt: order.deleted_at
			})),
			payments: payments.map<FinancePayment>((payment) => ({
				id: payment.id,
				orderId: payment.order_id,
				amount: payment.amount,
				paidAt: payment.paid_at,
				deletedAt: payment.deleted_at
			})),
			expenses: expenses.map(toFinanceExpense)
		};
	});
}

export async function createExpense(input: {
	supplierName: string;
	amount: number;
	purchasedAt: string;
	createdBy: string | null;
}): Promise<ExpenseRow> {
	const now = new Date().toISOString();
	const row: ExpenseRow = {
		id: uuid(),
		supplier_name: input.supplierName.trim(),
		amount: input.amount,
		purchased_at: input.purchasedAt,
		created_by: input.createdBy,
		deleted_at: null,
		created_at: now,
		updated_at: now
	};

	await expensesTable.put(row);
	await enqueue({
		entityId: row.id,
		table: 'expenses',
		op: 'insert',
		payload: { ...row }
	});
	return row;
}

export async function updateExpense(
	id: string,
	input: {
		supplierName: string;
		amount: number;
		purchasedAt: string;
	}
): Promise<void> {
	const existing = await expensesTable.get(id);
	if (!existing || existing.deleted_at) {
		throw new Error('El gasto no existe o ya fue eliminado.');
	}

	const now = new Date().toISOString();
	const supplier_name = input.supplierName.trim();
	const amount = input.amount;
	const purchased_at = input.purchasedAt;

	await expensesTable.put({
		...existing,
		supplier_name,
		amount,
		purchased_at,
		updated_at: now
	});

	await enqueue({
		entityId: id,
		table: 'expenses',
		op: 'update',
		payload: { supplier_name, amount, purchased_at }
	});
}

export async function deleteExpense(id: string): Promise<void> {
	const existing = await expensesTable.get(id);
	if (!existing || existing.deleted_at) return;

	const now = new Date().toISOString();
	await expensesTable.put({
		...existing,
		deleted_at: now,
		updated_at: now
	});

	await enqueue({
		entityId: id,
		table: 'expenses',
		op: 'update',
		payload: { deleted_at: now }
	});
}
