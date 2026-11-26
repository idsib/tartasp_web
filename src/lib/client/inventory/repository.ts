import { liveQuery, type EntityTable } from 'dexie';
import { balanceId, type Warehouses } from '#lib/client/db/schema.js';
import { db } from '#lib/client/db/db.js';
import { enqueue } from '#lib/client/sync/engine.js';
import { uuid } from '#lib/core/ids.js';
import type { Unit } from '#lib/core/units.js';
import {
	isLowStock,
	isManualMovement,
	type StockMovementType
} from '#lib/domain/inventory/stock.js';

/**
 * Inventory repository (browser only).
 *
 * Reads come from Dexie, like the rest of the app. Manual stock movements are
 * append-only inserts, which is exactly what the outbox was built for: the
 * movement is written locally (so the screen answers instantly, even offline)
 * and replayed to Supabase, where a trigger moves the balance. The local
 * balance update is only a prediction; the next pull overwrites it with the
 * server's arithmetic, so two devices never "add" at the same time.
 */

export type IngredientRow = {
	id: string;
	sku: string;
	name: string;
	category_id: string | null;
	unit: Unit;
	/** Cost in minor units per stock unit. */
	unit_cost: number;
	min_stock: number;
	barcode: string | null;
	storage_note: string | null;
	active: boolean;
	created_at: string;
	updated_at: string;
	deleted_at: string | null;
};

export type StockBalanceRow = {
	/** `balanceId(ingredient_id, warehouse_id)`: PostgreSQL has a composite key. */
	id: string;
	ingredient_id: string;
	warehouse_id: string;
	on_hand: number;
	reserved: number;
	last_movement_at: string;
	updated_at: string;
};

export type StockMovementRow = {
	id: string;
	ingredient_id: string;
	warehouse_id: string;
	type: StockMovementType;
	/** Signed, in the ingredient's stock unit. */
	quantity: number;
	unit_cost: number | null;
	ref_type: string | null;
	ref_id: string | null;
	occurred_at: string;
	created_by: string | null;
	notes: string | null;
	created_at: string;
	updated_at: string;
	deleted_at: string | null;
};

export type WasteReasonRow = {
	id: string;
	code: string;
	name: string;
	description: string | null;
};

export type InventoryItem = {
	ingredient: IngredientRow;
	onHand: number;
	reserved: number;
	lowStock: boolean;
};

export type InventorySnapshot = {
	warehouse: Warehouses | null;
	warehouses: Warehouses[];
	items: InventoryItem[];
	lowStockCount: number;
	/** Stock value in minor units, at each ingredient's reference cost. */
	totalValue: number;
};

export type InventoryDetail = {
	ingredient: IngredientRow | null;
	warehouses: Warehouses[];
	balances: StockBalanceRow[];
	movements: StockMovementRow[];
	wasteReasons: WasteReasonRow[];
};

/** Enough history to answer "what happened last month" without paging. */
const HISTORY_LIMIT = 100;

const ingredientsTable = db.ingredients as unknown as EntityTable<IngredientRow, 'id'>;
const balancesTable = db.stock_balances as unknown as EntityTable<StockBalanceRow, 'id'>;
const movementsTable = db.stock_movements as unknown as EntityTable<StockMovementRow, 'id'>;
const wasteReasonsTable = db.waste_reasons as unknown as EntityTable<WasteReasonRow, 'id'>;

function sortWarehouses(warehouses: Warehouses[]): Warehouses[] {
	return warehouses.sort((a, b) => {
		if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
		return a.name.localeCompare(b.name);
	});
}

function defaultWarehouse(warehouses: Warehouses[]): Warehouses | null {
	return warehouses.find((warehouse) => warehouse.is_default) ?? warehouses[0] ?? null;
}

/**
 * Ingredients with their balance in one warehouse (the default one unless the
 * screen asks for another). Low stock first: that is what the shop floor opens
 * the screen to check.
 */
export function watchInventory(warehouseId: string | null = null) {
	return liveQuery<InventorySnapshot>(async () => {
		const [allIngredients, balances, warehouses] = await Promise.all([
			ingredientsTable.toArray(),
			balancesTable.toArray(),
			db.warehouses.toArray()
		]);
		const ingredients = allIngredients.filter((ingredient) => !ingredient.deleted_at);

		const warehouse =
			warehouses.find((candidate) => candidate.id === warehouseId) ?? defaultWarehouse(warehouses);

		const byIngredient = new Map<string, StockBalanceRow>();
		for (const balance of balances) {
			if (balance.warehouse_id === warehouse?.id) byIngredient.set(balance.ingredient_id, balance);
		}

		const items = ingredients
			.map<InventoryItem>((ingredient) => {
				const balance = byIngredient.get(ingredient.id);
				const onHand = balance?.on_hand ?? 0;
				return {
					ingredient,
					onHand,
					reserved: balance?.reserved ?? 0,
					lowStock: ingredient.active && isLowStock(onHand, ingredient.min_stock)
				};
			})
			.sort((a, b) => {
				if (a.ingredient.active !== b.ingredient.active) return a.ingredient.active ? -1 : 1;
				if (a.lowStock !== b.lowStock) return a.lowStock ? -1 : 1;
				return a.ingredient.name.localeCompare(b.ingredient.name);
			});

		return {
			warehouse,
			warehouses: sortWarehouses(warehouses),
			items,
			lowStockCount: items.filter((item) => item.lowStock).length,
			totalValue: items.reduce(
				(total, item) => total + Math.round(item.onHand * item.ingredient.unit_cost),
				0
			)
		};
	});
}

/** One ingredient: balances per warehouse, recent ledger and waste reasons. */
export function watchInventoryDetail(ingredientId: string) {
	return liveQuery<InventoryDetail>(async () => {
		const [ingredient, warehouses, balances, movements, wasteReasons] = await Promise.all([
			ingredientsTable.get(ingredientId),
			db.warehouses.toArray(),
			balancesTable.where('ingredient_id').equals(ingredientId).toArray(),
			movementsTable.where('ingredient_id').equals(ingredientId).toArray(),
			wasteReasonsTable.toArray()
		]);

		return {
			ingredient: ingredient ?? null,
			warehouses: sortWarehouses(warehouses),
			balances,
			movements: movements
				.filter((movement) => !movement.deleted_at)
				.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
				.slice(0, HISTORY_LIMIT),
			wasteReasons: wasteReasons.sort((a, b) => a.name.localeCompare(b.name))
		};
	});
}

export type StockAdjustment = {
	ingredient: IngredientRow;
	warehouseId: string;
	/** Manual types only: documents own purchases and consumption. */
	type: 'adjustment' | 'waste' | 'count';
	/** Signed, in the ingredient's stock unit. */
	quantity: number;
	wasteReasonId?: string | null;
	notes?: string;
	recordedBy: string | null;
};

/**
 * Record a manual movement. Writes the movement and the predicted balance in
 * one Dexie transaction, then queues the insert; a failure to queue rolls the
 * local write back, so the screen never shows stock that will not be sent.
 */
export async function adjustStock(input: StockAdjustment): Promise<StockMovementRow> {
	if (input.ingredient.deleted_at) {
		throw new Error('Este ingrediente está eliminado del stock.');
	}

	const now = new Date().toISOString();
	const balance = await findBalance(input.ingredient.id, input.warehouseId);
	const onHand = balance?.on_hand ?? 0;
	const nextOnHand = roundQuantity(onHand + input.quantity);

	if (nextOnHand < 0) {
		throw new RangeError(`No hay existencias suficientes: quedan ${onHand}.`);
	}

	const movement: StockMovementRow = {
		id: uuid(),
		ingredient_id: input.ingredient.id,
		warehouse_id: input.warehouseId,
		type: input.type,
		quantity: input.quantity,
		unit_cost: null,
		ref_type: input.type === 'waste' && input.wasteReasonId ? 'waste_reason' : null,
		ref_id: input.type === 'waste' ? (input.wasteReasonId ?? null) : null,
		occurred_at: now,
		notes: input.notes?.trim() || null,
		created_by: input.recordedBy,
		created_at: now,
		updated_at: now,
		deleted_at: null
	};

	await db.transaction('rw', [movementsTable, balancesTable], async () => {
		await movementsTable.put(movement);
		await balancesTable.put({
			id: balanceId(input.ingredient.id, input.warehouseId),
			ingredient_id: input.ingredient.id,
			warehouse_id: input.warehouseId,
			on_hand: nextOnHand,
			reserved: balance?.reserved ?? 0,
			last_movement_at: now,
			updated_at: now
		});
	});

	await enqueue({
		entityId: movement.id,
		table: 'stock_movements',
		op: 'insert',
		payload: { ...movement }
	});

	return movement;
}

/**
 * Undo a manual movement.
 *
 * The ledger is append-only, so a delete is a soft delete (`deleted_at`) plus
 * the reverse of its quantity. The server applies the same arithmetic in the
 * `reverse_stock_movement()` trigger, which is the authoritative balance; the
 * local subtraction only keeps the screen honest while the outbox flushes.
 *
 * A movement that has not reached the server yet is simply removed together
 * with its queued insert: there is nothing to undo in the cloud.
 */
export async function deleteStockMovement(movementId: string): Promise<void> {
	const movement = await movementsTable.get(movementId);
	if (!movement || movement.deleted_at) return;
	if (!isManualMovement(movement.type)) {
		throw new Error('Solo se pueden borrar movimientos manuales.');
	}

	const now = new Date().toISOString();
	const queued = await db.sync_queue.where('entity_id').equals(movementId).toArray();
	const pendingInsert = queued.find((entry) => entry.op === 'insert' && entry.status === 'pending');

	if (pendingInsert) {
		const pendingIds = queued
			.filter((entry) => entry.id !== undefined && entry.status === 'pending')
			.map((entry) => entry.id as number);

		await db.transaction('rw', [movementsTable, balancesTable, db.sync_queue], async () => {
			await db.sync_queue.bulkDelete(pendingIds);
			await movementsTable.delete(movementId);
			await shiftBalance(movement.ingredient_id, movement.warehouse_id, -movement.quantity, now);
		});
		return;
	}

	const balance = await findBalance(movement.ingredient_id, movement.warehouse_id);
	const onHand = balance?.on_hand ?? 0;
	const nextOnHand = roundQuantity(onHand - movement.quantity);

	if (nextOnHand < 0) {
		throw new RangeError(`No se puede borrar el movimiento: solo quedan ${onHand} en stock.`);
	}

	await db.transaction('rw', [movementsTable, balancesTable], async () => {
		await movementsTable.put({ ...movement, deleted_at: now, updated_at: now });
		await balancesTable.put({
			id: balanceId(movement.ingredient_id, movement.warehouse_id),
			ingredient_id: movement.ingredient_id,
			warehouse_id: movement.warehouse_id,
			on_hand: nextOnHand,
			reserved: balance?.reserved ?? 0,
			last_movement_at: now,
			updated_at: now
		});
	});

	await enqueue({
		entityId: movementId,
		table: 'stock_movements',
		op: 'update',
		payload: { deleted_at: now }
	});
}

/** Three decimals is the precision of every quantity column. */
function roundQuantity(value: number): number {
	return Math.round(value * 1000) / 1000;
}

/** Optimistic balance shift; the next pull overwrites it with the server's. */
async function shiftBalance(
	ingredientId: string,
	warehouseId: string,
	delta: number,
	at: string
): Promise<void> {
	const balance = await findBalance(ingredientId, warehouseId);
	await balancesTable.put({
		id: balanceId(ingredientId, warehouseId),
		ingredient_id: ingredientId,
		warehouse_id: warehouseId,
		on_hand: roundQuantity((balance?.on_hand ?? 0) + delta),
		reserved: balance?.reserved ?? 0,
		last_movement_at: at,
		updated_at: at
	});
}

/**
 * Balances written by older app versions may lack the materialised `id` (the
 * server has a composite key). Falling back to the natural key keeps the
 * optimistic update from reading 0 and doubling the visible stock.
 */
async function findBalance(
	ingredientId: string,
	warehouseId: string
): Promise<StockBalanceRow | null> {
	const direct = await balancesTable.get(balanceId(ingredientId, warehouseId));
	if (direct) return direct;

	const legacy = await balancesTable
		.where('ingredient_id')
		.equals(ingredientId)
		.and((row) => row.warehouse_id === warehouseId)
		.first();
	return legacy ?? null;
}
