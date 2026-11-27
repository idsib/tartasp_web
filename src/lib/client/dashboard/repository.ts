import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { today } from '#lib/core/dates.js';
import { isLowStock } from '#lib/domain/inventory/stock.js';
import {
	isOpenOrder,
	summarizeOrders,
	summarizePaymentsForDay,
	type DashboardOrder,
	type OrderSummary
} from '#lib/domain/dashboard/summary.js';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';
import type { CustomerRow, OrderRow, PaymentRow } from '#lib/client/orders/repository.js';
import type {
	IngredientRow,
	StockBalanceRow,
	StockMovementRow
} from '#lib/client/inventory/repository.js';

/**
 * Dashboard repository (browser only).
 *
 * One `liveQuery` over the tables the home screen needs, so the figures move
 * with reality: a new order, a payment or a stock movement shows up as soon as
 * the sync engine writes it into Dexie — with or without network.
 *
 * The lists are capped on purpose. The dashboard is a glance, not a report:
 * the full screens are one tap away and show everything.
 */

/** Attention items shown per section before "ver todo". */
const SECTION_LIMIT = 4;

export type DeliveryEntry = {
	order: OrderRow;
	customer: CustomerRow | null;
};

export type StockAlert = {
	ingredient: IngredientRow;
	onHand: number;
	reserved: number;
};

export type MovementEntry = {
	movement: StockMovementRow;
	/** Null only if the ledger points at a row this device never received. */
	ingredient: IngredientRow | null;
};

export type DashboardSnapshot = {
	summary: OrderSummary;
	/** Total money collected today (in minor units, bakery local time). */
	collectedToday: number;
	/** Number of payments recorded today. */
	collectedTodayCount: number;
	/** Deliveries dated today (delivered ones included: they are today's work). */
	todayDeliveries: DeliveryEntry[];
	/** Live deliveries whose day has already passed, oldest first. */
	lateDeliveries: DeliveryEntry[];
	/** Warehouse the balances below belong to (the default one). */
	warehouseName: string | null;
	/** How many ingredients exist at all (zero explains an empty stock panel). */
	ingredientCount: number;
	lowStock: StockAlert[];
	lowStockCount: number;
	/** Stock value in minor units, at each ingredient's reference cost. */
	totalStockValue: number;
	/** Latest ledger entries, newest first. */
	recentMovements: MovementEntry[];
};

const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const paymentsTable = db.payments as unknown as EntityTable<PaymentRow, 'id'>;
const customersTable = db.customers as unknown as EntityTable<CustomerRow, 'id'>;
const ingredientsTable = db.ingredients as unknown as EntityTable<IngredientRow, 'id'>;
const balancesTable = db.stock_balances as unknown as EntityTable<StockBalanceRow, 'id'>;
const movementsTable = db.stock_movements as unknown as EntityTable<StockMovementRow, 'id'>;

function toDomainOrder(order: OrderRow, paidTotal: number): DashboardOrder {
	return {
		status: order.status,
		deliveryDate: order.delivery_date,
		total: order.total,
		paidTotal,
		deletedAt: order.deleted_at
	};
}

/** Oldest delivery first: the most overdue order is the most urgent one. */
function compareByDelivery(a: OrderRow, b: OrderRow): number {
	const byDate = a.delivery_date.localeCompare(b.delivery_date);
	if (byDate !== 0) return byDate;
	return (a.delivery_slot ?? '').localeCompare(b.delivery_slot ?? '');
}

/** Worst stock first: the further below the minimum, the higher it climbs. */
function stockSeverity(alert: StockAlert): number {
	return alert.onHand - alert.ingredient.min_stock;
}

export function watchDashboard() {
	return liveQuery<DashboardSnapshot>(async () => {
		const [orders, payments, customers, ingredients, balances, movements, warehouses] =
			await Promise.all([
				ordersTable.toArray(),
				paymentsTable.toArray(),
				customersTable.toArray(),
				ingredientsTable.toArray(),
				balancesTable.toArray(),
				movementsTable.toArray(),
				db.warehouses.toArray()
			]);

		const reference = today();
		const customersById = new Map(customers.map((customer) => [customer.id, customer]));
		const paidById = paidTotalsByOrder(payments, (payment) => payment.order_id);
		const paidTotalOf = (order: OrderRow): number => paidById.get(order.id) ?? order.paid_total;
		const liveOrders = orders.filter((order) => order.deleted_at === null);
		const activeOrderIds = new Set(
			liveOrders.filter((order) => order.status !== 'cancelled').map((order) => order.id)
		);
		const liveIngredients = ingredients.filter((ingredient) => !ingredient.deleted_at);
		const liveMovements = movements.filter((movement) => !movement.deleted_at);

		const toEntry = (order: OrderRow): DeliveryEntry => ({
			order,
			customer: customersById.get(order.customer_id) ?? null
		});

		const todayDeliveries = liveOrders
			.filter((order) => order.status !== 'cancelled' && order.delivery_date === reference)
			.sort((a, b) => (a.delivery_slot ?? '~').localeCompare(b.delivery_slot ?? '~'))
			.map(toEntry);

		const lateDeliveries = liveOrders
			.filter(
				(order) =>
					isOpenOrder(toDomainOrder(order, paidTotalOf(order))) && order.delivery_date < reference
			)
			.sort(compareByDelivery)
			.slice(0, SECTION_LIMIT)
			.map(toEntry);

		const { collectedToday, collectedTodayCount } = summarizePaymentsForDay(
			payments.map((payment) => ({
				amount: payment.amount,
				paidAt: payment.paid_at,
				orderActive: activeOrderIds.has(payment.order_id)
			})),
			reference
		);

		// Stock is shown for one warehouse, the same one the stock screen opens
		// on, so the two screens never disagree about "what we have".
		const warehouse = warehouses.find((row) => row.is_default) ?? warehouses[0] ?? null;
		const onHandByIngredient = new Map<string, StockBalanceRow>();
		for (const balance of balances) {
			if (balance.warehouse_id === warehouse?.id)
				onHandByIngredient.set(balance.ingredient_id, balance);
		}

		let totalStockValue = 0;
		const alerts: StockAlert[] = [];
		for (const ingredient of liveIngredients) {
			const balance = onHandByIngredient.get(ingredient.id);
			const onHand = balance?.on_hand ?? 0;
			totalStockValue += Math.round(onHand * ingredient.unit_cost);

			if (ingredient.active && isLowStock(onHand, ingredient.min_stock)) {
				alerts.push({ ingredient, onHand, reserved: balance?.reserved ?? 0 });
			}
		}
		alerts.sort(
			(a, b) =>
				stockSeverity(a) - stockSeverity(b) || a.ingredient.name.localeCompare(b.ingredient.name)
		);

		const ingredientsById = new Map(
			liveIngredients.map((ingredient) => [ingredient.id, ingredient])
		);
		const recentMovements = liveMovements
			.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
			.slice(0, SECTION_LIMIT)
			.map<MovementEntry>((movement) => ({
				movement,
				ingredient: ingredientsById.get(movement.ingredient_id) ?? null
			}));

		return {
			summary: summarizeOrders(
				orders.map((order) => toDomainOrder(order, paidTotalOf(order))),
				reference
			),
			collectedToday,
			collectedTodayCount,
			todayDeliveries,
			lateDeliveries,
			warehouseName: warehouse?.name ?? null,
			ingredientCount: liveIngredients.length,
			lowStock: alerts.slice(0, SECTION_LIMIT),
			lowStockCount: alerts.length,
			totalStockValue,
			recentMovements
		};
	});
}
