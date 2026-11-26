import { addDays, fromIsoDate, toIsoDate, weekdayIndex } from '#lib/core/dates.js';
import type { Unit } from '#lib/core/units.js';
import {
	deliveryUrgency,
	isKitchenActive,
	pendingAmount,
	type DashboardOrder
} from '#lib/domain/dashboard/summary.js';
import { isLowStock } from '#lib/domain/inventory/stock.js';
import type { OrderStatus } from '#lib/domain/orders/order.js';
import {
	productionDemand,
	productionShortfalls,
	type ProductionStatus
} from '#lib/domain/production/production.js';
import type { Recipe, RecipeLine } from '#lib/domain/catalog/product.js';

/**
 * Calendar domain: pure scheduling, date-grid, and event-projection rules.
 *
 * Projects existing orders, production runs, and inventory alerts onto
 * calendar days and time slots without touching Dexie or the network.
 */

export type CalendarView = 'month' | 'week' | 'day';
export type CalendarEventKind = 'delivery' | 'prep' | 'stock_alert';

export type CalendarOrderInput = DashboardOrder & {
	id: string;
	code: string;
	customerName: string;
	deliverySlot: string | null;
	itemsSummary: string;
};

export type CalendarProductionInput = {
	id: string;
	code: string;
	productId: string;
	productName: string;
	recipeId: string;
	plannedQuantity: number;
	status: ProductionStatus;
	scheduledFor: string;
	orderId: string | null;
	deletedAt: string | null;
};

export type CalendarIngredientInput = {
	id: string;
	name: string;
	unit: Unit;
	minStock: number;
	onHand: number;
	reserved: number;
	active: boolean;
};

export type CalendarRecipeInput = {
	recipe: Pick<Recipe, 'id' | 'yieldQuantity' | 'yieldUnit'>;
	lines: readonly Pick<RecipeLine, 'ingredientId' | 'quantity' | 'unit' | 'wastePercent'>[];
};

export type TimeSlotRange = {
	/** Start hour in 24h decimal (e.g. 10.5 for 10:30). */
	startHour: number;
	/** End hour in 24h decimal (e.g. 12.0 for 12:00). */
	endHour: number;
};

export type CalendarEvent =
	| {
			id: string;
			kind: 'delivery';
			date: string;
			slot: TimeSlotRange | null;
			slotLabel: string | null;
			title: string;
			subtitle: string;
			orderId: string;
			code: string;
			status: OrderStatus;
			urgency: 'late' | 'today' | 'soon' | 'later';
			total: number;
			pending: number;
	  }
	| {
			id: string;
			kind: 'prep';
			date: string;
			slot: null;
			slotLabel: string | null;
			title: string;
			subtitle: string;
			orderId: string | null;
			productionOrderId: string | null;
			statusLabel: string;
			isOverdue: boolean;
	  }
	| {
			id: string;
			kind: 'stock_alert';
			date: string;
			slot: null;
			slotLabel: null;
			title: string;
			subtitle: string;
			ingredientId: string;
			onHand: number;
			minStock: number;
			unit: Unit;
			severity: 'critical' | 'warn';
	  };

/** First day (`yyyy-mm-dd`) of the month containing `anchorDate`. */
export function monthStart(anchorDate: string): string {
	const date = fromIsoDate(anchorDate);
	return toIsoDate(new Date(date.getFullYear(), date.getMonth(), 1));
}

/**
 * Complete Monday-to-Sunday weeks covering the month of `anchorDate`
 * (always 35 or 42 ISO date strings).
 */
export function monthGridDays(anchorDate: string): string[] {
	const first = monthStart(anchorDate);
	const firstWeekday = weekdayIndex(first); // 0 = Mon .. 6 = Sun
	const gridStart = addDays(first, -firstWeekday);

	const firstDate = fromIsoDate(first);
	const daysInMonth = new Date(firstDate.getFullYear(), firstDate.getMonth() + 1, 0).getDate();
	const totalCells = firstWeekday + daysInMonth > 35 ? 42 : 35;

	const days: string[] = [];
	for (let index = 0; index < totalCells; index += 1) {
		days.push(addDays(gridStart, index));
	}
	return days;
}

/** Seven ISO dates (Monday..Sunday) for the week containing `anchorDate`. */
export function weekDays(anchorDate: string): string[] {
	const offset = weekdayIndex(anchorDate);
	const monday = addDays(anchorDate, -offset);
	const days: string[] = [];
	for (let index = 0; index < 7; index += 1) {
		days.push(addDays(monday, index));
	}
	return days;
}

/** Shift `anchorDate` forward or backward by one month, week, or day. */
export function shiftAnchor(anchorDate: string, view: CalendarView, direction: -1 | 1): string {
	if (view === 'day') return addDays(anchorDate, direction);
	if (view === 'week') return addDays(anchorDate, direction * 7);

	const current = fromIsoDate(anchorDate);
	const targetMonth = current.getMonth() + direction;
	const targetYear = current.getFullYear() + Math.floor(targetMonth / 12);
	const normalizedMonth = ((targetMonth % 12) + 12) % 12;
	const lastDayOfTarget = new Date(targetYear, normalizedMonth + 1, 0).getDate();
	const clampedDay = Math.min(current.getDate(), lastDayOfTarget);
	return toIsoDate(new Date(targetYear, normalizedMonth, clampedDay));
}

/**
 * Parse a free-form delivery slot like `"10:00-12:00"` or `"9:30"` into
 * decimal hours for the day/week time grid. Returns `null` when there is no
 * numeric time (e.g. `"mañana"` or empty), so the UI places it in All-Day.
 */
export function parseSlotHourRange(slot: string | null): TimeSlotRange | null {
	if (!slot) return null;
	const match = /(\d{1,2})(?::(\d{2}))?\s*(?:[-–a]\s*(\d{1,2})(?::(\d{2}))?)?/i.exec(slot.trim());
	if (!match) return null;

	const startH = Number.parseInt(match[1] ?? '', 10);
	const startM = Number.parseInt(match[2] ?? '0', 10);
	if (!Number.isInteger(startH) || startH < 0 || startH > 23 || startM < 0 || startM > 59) {
		return null;
	}

	const startHour = startH + startM / 60;
	let endHour = startHour + 1;

	if (match[3] !== undefined) {
		const endH = Number.parseInt(match[3], 10);
		const endM = Number.parseInt(match[4] ?? '0', 10);
		if (Number.isInteger(endH) && endH >= 0 && endH <= 23 && endM >= 0 && endM <= 59) {
			const candidate = endH + endM / 60;
			if (candidate > startHour) endHour = candidate;
		}
	}

	return {
		startHour,
		endHour: Math.min(24, Math.max(startHour + 0.5, endHour))
	};
}

const PRODUCTION_STATUS_LABEL: Record<ProductionStatus, string> = {
	planned: 'Planificada',
	in_progress: 'En curso',
	completed: 'Completada',
	cancelled: 'Cancelada'
};

/**
 * Build all calendar events from orders, production orders, and inventory.
 *
 * - Deliveries: all non-deleted, non-cancelled orders on `deliveryDate`.
 * - Prep tasks: active `production_orders` on `scheduledFor`, PLUS derived prep
 *   tasks for active kitchen orders (`confirmed` / `in_production`) without a
 *   linked production run (scheduled the day before delivery, or on `reference`
 *   if already due/overdue).
 * - Stock alerts: active ingredients below/at `minStock` (shown on `reference`)
 *   and any ingredient shortfalls for planned `production_orders` (shown on
 *   their `scheduledFor` date).
 */
export function buildCalendarEvents(input: {
	orders: readonly CalendarOrderInput[];
	productionOrders?: readonly CalendarProductionInput[];
	ingredients: readonly CalendarIngredientInput[];
	recipesById?: ReadonlyMap<string, CalendarRecipeInput>;
	reference: string;
}): CalendarEvent[] {
	const {
		orders,
		productionOrders = [],
		ingredients,
		recipesById = new Map<string, CalendarRecipeInput>(),
		reference
	} = input;

	const events: CalendarEvent[] = [];
	const ordersWithProduction = new Set<string>();

	// 1. Explicit production orders (preparation tasks + recipe shortfall checks)
	const ingredientsById = new Map(ingredients.map((item) => [item.id, item]));
	const balanceList = ingredients.map((item) => ({
		ingredientId: item.id,
		onHand: item.onHand,
		reserved: item.reserved
	}));

	for (const prod of productionOrders) {
		if (prod.deletedAt !== null || prod.status === 'cancelled') continue;
		if (prod.orderId) ordersWithProduction.add(prod.orderId);

		events.push({
			id: `prep-prod-${prod.id}`,
			kind: 'prep',
			date: prod.scheduledFor,
			slot: null,
			slotLabel: null,
			title: `Prep · ${prod.productName}`,
			subtitle: `${prod.code} · ${prod.plannedQuantity} ud.`,
			orderId: prod.orderId,
			productionOrderId: prod.id,
			statusLabel: PRODUCTION_STATUS_LABEL[prod.status],
			isOverdue: prod.status !== 'completed' && prod.scheduledFor < reference
		});

		if (prod.status !== 'completed') {
			const recipeData = recipesById.get(prod.recipeId);
			if (recipeData && recipeData.recipe.yieldQuantity > 0) {
				const demand = productionDemand(recipeData.recipe, recipeData.lines, prod.plannedQuantity);
				const shortfalls = productionShortfalls(demand, balanceList);
				for (const shortfall of shortfalls) {
					const ing = ingredientsById.get(shortfall.ingredientId);
					if (!ing) continue;
					events.push({
						id: `shortfall-${prod.id}-${ing.id}`,
						kind: 'stock_alert',
						date: prod.scheduledFor,
						slot: null,
						slotLabel: null,
						title: `Falta ${ing.name}`,
						subtitle: `Necesario para ${prod.code}: ${shortfall.requested} ${shortfall.unit} (disp. ${shortfall.available})`,
						ingredientId: ing.id,
						onHand: ing.onHand,
						minStock: ing.minStock,
						unit: ing.unit,
						severity: shortfall.available <= 0 ? 'critical' : 'warn'
					});
				}
			}
		}
	}

	// 2. Deliveries + derived kitchen prep tasks for orders without production runs
	for (const order of orders) {
		if (order.deletedAt !== null || order.status === 'cancelled') continue;

		const pending = pendingAmount(order);
		const urgency = deliveryUrgency(order, reference);

		events.push({
			id: `delivery-${order.id}`,
			kind: 'delivery',
			date: order.deliveryDate,
			slot: parseSlotHourRange(order.deliverySlot),
			slotLabel: order.deliverySlot,
			title: order.customerName,
			subtitle: order.itemsSummary ? `${order.code} · ${order.itemsSummary}` : order.code,
			orderId: order.id,
			code: order.code,
			status: order.status,
			urgency,
			total: order.total,
			pending
		});

		if (
			!ordersWithProduction.has(order.id) &&
			isKitchenActive(order.status) &&
			order.status !== 'ready'
		) {
			const dayBefore = addDays(order.deliveryDate, -1);
			const prepDate = dayBefore < reference ? reference : dayBefore;
			events.push({
				id: `prep-order-${order.id}`,
				kind: 'prep',
				date: prepDate,
				slot: null,
				slotLabel: order.deliverySlot,
				title: `Preparar ${order.code}`,
				subtitle: order.itemsSummary
					? `${order.customerName} · ${order.itemsSummary}`
					: order.customerName,
				orderId: order.id,
				productionOrderId: null,
				statusLabel: order.status === 'in_production' ? 'En cocina' : 'Pendiente',
				isOverdue: order.deliveryDate < reference
			});
		}
	}

	// 3. Current low-stock inventory alerts (anchored on today's date)
	for (const ingredient of ingredients) {
		if (!ingredient.active) continue;
		if (!isLowStock(ingredient.onHand, ingredient.minStock)) continue;

		events.push({
			id: `stock-${ingredient.id}`,
			kind: 'stock_alert',
			date: reference,
			slot: null,
			slotLabel: null,
			title: `Stock bajo: ${ingredient.name}`,
			subtitle: `Disponible ${ingredient.onHand} ${ingredient.unit} · mín. ${ingredient.minStock} ${ingredient.unit}`,
			ingredientId: ingredient.id,
			onHand: ingredient.onHand,
			minStock: ingredient.minStock,
			unit: ingredient.unit,
			severity: ingredient.onHand <= 0 ? 'critical' : 'warn'
		});
	}

	return events;
}

/** Group calendar events by ISO date (`yyyy-mm-dd`) for O(1) cell lookups. */
export function groupEventsByDate(events: readonly CalendarEvent[]): Map<string, CalendarEvent[]> {
	const map = new Map<string, CalendarEvent[]>();
	for (const event of events) {
		const bucket = map.get(event.date);
		if (bucket) bucket.push(event);
		else map.set(event.date, [event]);
	}
	return map;
}
