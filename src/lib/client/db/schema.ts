import type { EntityId } from '#lib/domain/shared/entities.js';

/**
 * Local record shapes for the tables that Dexie keys differently from
 * PostgreSQL. Kept in one place so the sync engine has a single mapping to
 * reason about.
 */

export type Warehouses = {
	id: EntityId;
	code: string;
	name: string;
	address: string | null;
	is_default: boolean;
	created_at: string;
	updated_at: string;
};

/**
 * Compound-keyed tables in PostgreSQL become single-`id` tables here, with the
 * natural key kept as indexed fields. IndexedDB has no composite primary keys,
 * so the composite is materialised as a string.
 */
export function balanceId(ingredientId: EntityId, warehouseId: EntityId): string {
	return `${ingredientId}__${warehouseId}`;
}
