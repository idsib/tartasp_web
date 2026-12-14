import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { today } from '#lib/core/dates.js';
import {
	buildCalendarEvents,
	groupEventsByDate,
	type CalendarEvent,
	type CalendarIngredientInput,
	type CalendarOrderInput,
	type CalendarProductionInput,
	type CalendarRecipeInput
} from '#lib/domain/calendar/calendar.js';
import type { ProductionStatus } from '#lib/domain/production/production.js';
import type { Unit } from '#lib/core/units.js';
import { paidTotalsByOrder } from '#lib/domain/orders/payments.js';
import type {
	CustomerRow,
	OrderLineRow,
	OrderRow,
	PaymentRow,
	ProductRow
} from '#lib/client/orders/repository.js';
import type { IngredientRow, StockBalanceRow } from '#lib/client/inventory/repository.js';

/**
 * Calendar repository (browser only).
 *
 * One `liveQuery` over orders, order lines, production orders, recipes, and
 * stock balances in Dexie. Reacts immediately to local outbox writes and
 * background sync pulls, online or offline.
 */

type ProductionOrderRow = {
	id: string;
	code: string;
	product_id: string;
	recipe_id: string;
	planned_quantity: number;
	status: ProductionStatus;
	scheduled_for: string;
	order_id: string | null;
	deleted_at: string | null;
};

type RecipeRow = {
	id: string;
	yield_quantity: number;
	yield_unit: string;
};

type RecipeLineRow = {
	id: string;
	recipe_id: string;
	ingredient_id: string;
	quantity: number;
	unit: string;
	waste_percent: number;
};

export type CalendarSnapshot = {
	reference: string;
	warehouseName: string | null;
	events: CalendarEvent[];
	byDate: Map<string, CalendarEvent[]>;
	counts: {
		deliveries: number;
		prep: number;
		stockAlerts: number;
	};
};

const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const paymentsTable = db.payments as unknown as EntityTable<PaymentRow, 'id'>;
const orderLinesTable = db.order_lines as unknown as EntityTable<OrderLineRow, 'id'>;
const customersTable = db.customers as unknown as EntityTable<CustomerRow, 'id'>;
const productsTable = db.products as unknown as EntityTable<ProductRow, 'id'>;
const ingredientsTable = db.ingredients as unknown as EntityTable<IngredientRow, 'id'>;
const balancesTable = db.stock_balances as unknown as EntityTable<StockBalanceRow, 'id'>;
const productionOrdersTable = db.production_orders as unknown as EntityTable<
	ProductionOrderRow,
	'id'
>;
const recipesTable = db.recipes as unknown as EntityTable<RecipeRow, 'id'>;
const recipeLinesTable = db.recipe_lines as unknown as EntityTable<RecipeLineRow, 'id'>;

function summarizeOrderLines(
	lines: readonly OrderLineRow[],
	productsById: ReadonlyMap<string, ProductRow>
): string {
	if (lines.length === 0) return '';
	const first = lines[0];
	if (!first) return '';
	const firstLabel =
		first.description ||
		(first.product_id ? productsById.get(first.product_id)?.name : null) ||
		'Producto';
	if (lines.length === 1) {
		return first.quantity > 1 ? `${first.quantity}× ${firstLabel}` : firstLabel;
	}
	return `${firstLabel} +${lines.length - 1}`;
}

export function watchCalendar() {
	return liveQuery<CalendarSnapshot>(async () => {
		const [
			orders,
			payments,
			orderLines,
			customers,
			products,
			ingredients,
			balances,
			warehouses,
			productionOrders,
			recipes,
			recipeLines
		] = await Promise.all([
			ordersTable.toArray(),
			paymentsTable.toArray(),
			orderLinesTable.toArray(),
			customersTable.toArray(),
			productsTable.toArray(),
			ingredientsTable.toArray(),
			balancesTable.toArray(),
			db.warehouses.toArray(),
			productionOrdersTable.toArray(),
			recipesTable.toArray(),
			recipeLinesTable.toArray()
		]);

		const paidById = paidTotalsByOrder(payments, (payment) => payment.order_id);

		const reference = today();
		const customersById = new Map(customers.map((customer) => [customer.id, customer]));
		const productsById = new Map(products.map((product) => [product.id, product]));

		const linesByOrder = new Map<string, OrderLineRow[]>();
		for (const line of orderLines) {
			if (line.deleted_at !== null) continue;
			const bucket = linesByOrder.get(line.order_id);
			if (bucket) bucket.push(line);
			else linesByOrder.set(line.order_id, [line]);
		}

		const domainOrders: CalendarOrderInput[] = orders.map((order) => ({
			id: order.id,
			code: order.code,
			customerName: customersById.get(order.customer_id)?.name ?? 'Cliente sin ficha',
			status: order.status,
			deliveryDate: order.delivery_date,
			deliverySlot: order.delivery_slot,
			total: order.total,
			paidTotal: paidById.get(order.id) ?? order.paid_total,
			deletedAt: order.deleted_at,
			itemsSummary: summarizeOrderLines(linesByOrder.get(order.id) ?? [], productsById)
		}));

		const warehouse = warehouses.find((row) => row.is_default) ?? warehouses[0] ?? null;
		const balanceByIngredient = new Map<string, StockBalanceRow>();
		for (const balance of balances) {
			if (balance.warehouse_id === warehouse?.id) {
				balanceByIngredient.set(balance.ingredient_id, balance);
			}
		}

		const domainIngredients: CalendarIngredientInput[] = ingredients.map((ingredient) => {
			const balance = balanceByIngredient.get(ingredient.id);
			return {
				id: ingredient.id,
				name: ingredient.name,
				unit: ingredient.unit,
				minStock: ingredient.min_stock,
				onHand: balance?.on_hand ?? 0,
				reserved: balance?.reserved ?? 0,
				active: ingredient.active
			};
		});

		const recipeLinesMap = new Map<string, RecipeLineRow[]>();
		for (const line of recipeLines) {
			const bucket = recipeLinesMap.get(line.recipe_id);
			if (bucket) bucket.push(line);
			else recipeLinesMap.set(line.recipe_id, [line]);
		}

		const recipesById = new Map<string, CalendarRecipeInput>();
		for (const recipe of recipes) {
			recipesById.set(recipe.id, {
				recipe: {
					id: recipe.id,
					yieldQuantity: recipe.yield_quantity,
					yieldUnit: recipe.yield_unit as Unit
				},
				lines: (recipeLinesMap.get(recipe.id) ?? []).map((line) => ({
					ingredientId: line.ingredient_id,
					quantity: line.quantity,
					unit: line.unit as Unit,
					wastePercent: line.waste_percent
				}))
			});
		}

		const domainProduction: CalendarProductionInput[] = productionOrders.map((prod) => ({
			id: prod.id,
			code: prod.code,
			productId: prod.product_id,
			productName: productsById.get(prod.product_id)?.name ?? 'Producción',
			recipeId: prod.recipe_id,
			plannedQuantity: prod.planned_quantity,
			status: prod.status,
			scheduledFor: prod.scheduled_for,
			orderId: prod.order_id,
			deletedAt: prod.deleted_at
		}));

		const events = buildCalendarEvents({
			orders: domainOrders,
			productionOrders: domainProduction,
			ingredients: domainIngredients,
			recipesById,
			reference
		});

		let deliveries = 0;
		let prep = 0;
		let stockAlerts = 0;
		for (const event of events) {
			if (event.kind === 'delivery') deliveries += 1;
			else if (event.kind === 'prep') prep += 1;
			else stockAlerts += 1;
		}

		return {
			reference,
			warehouseName: warehouse?.name ?? null,
			events,
			byDate: groupEventsByDate(events),
			counts: { deliveries, prep, stockAlerts }
		};
	});
}
