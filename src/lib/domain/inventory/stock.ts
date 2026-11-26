import type { Unit } from '#lib/core/units.js';
import type { EntityId, IsoTimestamp, SyncedEntity } from '../shared/entities.js';

/**
 * Inventory domain.
 *
 * The core design decision: `stock_movements` is an **append-only ledger**.
 * Balances are derived, never hand-edited. This gives real auditability and
 * makes weighted-average costing possible, which matters when the price of
 * flour, sugar or butter changes every season.
 */

/** What produced a movement. Kept narrow: waste is the reason to measure. */
export type StockMovementType =
	| 'purchase' // receipt from a supplier
	| 'adjustment' // manual correction after a stock count
	| 'consumption' // used by production
	| 'waste' // spoiled / expired
	| 'transfer_in' // warehouse transfer, receiving side
	| 'transfer_out' // warehouse transfer, issuing side
	| 'return' // returned to a supplier
	| 'count'; // stock count delta

export type StockMovement = SyncedEntity & {
	ingredientId: EntityId;
	warehouseId: EntityId;

	/**
	 * Signed quantity in the ingredient's stock unit.
	 * Positive increases the balance, negative decreases it. Keeping the sign
	 * in the data (rather than a separate direction column) makes the running
	 * total a plain `sum()`.
	 */
	quantity: number;
	unit: Unit;

	/** Unit cost in minor units (cents) at the moment of the movement. */
	unitCost: number | null;

	type: StockMovementType;
	/** Reference to the originating document (order, production run, count). */
	refType: string | null;
	refId: EntityId | null;

	/** When it physically happened, which may differ from when it was recorded. */
	occurredAt: IsoTimestamp;
	notes?: string;
};

/** Materialised balance per ingredient and warehouse. */
export type StockBalance = {
	ingredientId: EntityId;
	warehouseId: EntityId;
	onHand: number;
	/** Committed to production orders that have not consumed stock yet. */
	reserved: number;
	/** ISO timestamp of the last movement applied, used by the sync engine. */
	lastMovementAt: IsoTimestamp;
};

/** Catalog entry for a raw material tracked in stock. */
export type Ingredient = SyncedEntity & {
	sku: string;
	name: string;
	categoryId: EntityId | null;
	unit: Unit;
	/** Current purchase cost in minor units per stock unit. */
	unitCost: number;
	/** Reorder point: below this the dashboard flags the ingredient. */
	minStock: number;
	/** Barcode, usually `ean_13`; scanned at goods-in to pick the ingredient. */
	barcode: string | null;
	/** Optional storage hint, shown on the stock screen. */
	storageNote?: string;
	active: boolean;
};

/**
 * Types a person creates by hand from the stock screen.
 *
 * Document movements (purchase, consumption, transfers, returns) belong to the
 * document that produced them, so only manual rows may be undone from the
 * ledger itself. Mirrors the `stock_movements_soft_delete` RLS policy and the
 * guard trigger in migration 0018.
 */
const MANUAL_MOVEMENT_TYPES: ReadonlySet<StockMovementType> = new Set([
	'adjustment',
	'waste',
	'count'
]);

export function isManualMovement(type: StockMovementType): boolean {
	return MANUAL_MOVEMENT_TYPES.has(type);
}

/** Why stock left the business. Required for every `waste` movement. */
export type WasteReason = {
	id: EntityId;
	code: string;
	name: string;
	description?: string;
};

export type StockState = {
	balance: number;
	reserved: number;
	/** balance minus reserved, i.e. what production may actually consume. */
	available: number;
};

/** Pure balance computation, shared by UI and server-side checks. */
export function stockState(balance: Pick<StockBalance, 'onHand' | 'reserved'>): StockState {
	const available = balance.onHand - balance.reserved;
	return { balance: balance.onHand, reserved: balance.reserved, available };
}

/**
 * Whether the stock screen should warn about this ingredient.
 *
 * `minStock === 0` means "not tracked" (a decoration, not something the bakery
 * restocks), so it never raises a warning. The reorder point itself counts as
 * low: at the minimum you already need to buy.
 */
export function isLowStock(onHand: number, minStock: number): boolean {
	return minStock > 0 && onHand <= minStock;
}

/**
 * Signed movement needed to make the ledger match a physical count.
 * Rounded to the column's three decimals so floating point never queues a
 * movement that the database would refuse as `0.0000001`.
 */
export function countDelta(counted: number, onHand: number): number {
	return Math.round((counted - onHand) * 1000) / 1000;
}

/**
 * Business rule: how much of an ingredient a recipe may consume.
 * Returns `null` when the request is not satisfiable, so callers can decide
 * whether to block the production order or surface a warning.
 */
export function consumableQuantity(state: StockState, requested: number): number | null {
	if (requested < 0) return null;
	if (requested > state.available) return null;
	return requested;
}

/**
 * Weighted average cost update after a receipt.
 * `previousCost` is the current average in minor units, `previousQty` the
 * quantity it applies to. Returns the new average cost.
 */
export function weightedAverageCost(
	previousCost: number,
	previousQty: number,
	incomingCost: number,
	incomingQty: number
): number {
	if (incomingQty < 0) throw new RangeError('incomingQty must be >= 0');
	if (previousQty < 0) throw new RangeError('previousQty must be >= 0');
	if (incomingQty === 0) return previousCost;
	if (previousQty === 0) return incomingCost;
	const totalValue = previousCost * previousQty + incomingCost * incomingQty;
	return Math.round(totalValue / (previousQty + incomingQty));
}
