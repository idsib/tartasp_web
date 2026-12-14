import type { EntityId, IsoTimestamp, SyncedEntity } from '../shared/entities.js';
import type { Recipe, RecipeLine } from '../catalog/product.js';
import { ingredientRequirement } from '../catalog/product.js';
import type { Unit } from '#lib/core/units.js';

/**
 * Production domain: turning recipes into product.
 *
 * A `production_order` is a planned batch. Its steps are the unit of work the
 * bakery staff tick off; each step can be assigned to a worker, which is how
 * the "workers" domain connects to production.
 */

export type ProductionStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';

export type ProductionOrder = SyncedEntity & {
	code: string;
	productId: EntityId;
	recipeId: EntityId;
	/** How much of the yield this run is planned for. */
	plannedQuantity: number;
	/** Actual output, filled in on completion. */
	producedQuantity: number | null;
	status: ProductionStatus;
	/** ISO date the run is scheduled for. */
	scheduledFor: string;
	startedAt: IsoTimestamp | null;
	completedAt: IsoTimestamp | null;
	/** Optional link to the order this run exists for. */
	orderId: EntityId | null;
	createdBy: EntityId | null;
	notes?: string;
};

export type ProductionStep = SyncedEntity & {
	productionOrderId: EntityId;
	seq: number;
	description: string;
	status: 'pending' | 'in_progress' | 'done' | 'blocked';
	assignedTo: EntityId | null;
	startedAt: IsoTimestamp | null;
	completedAt: IsoTimestamp | null;
	notes?: string;
};

const PRODUCTION_TRANSITIONS: Record<ProductionStatus, readonly ProductionStatus[]> = {
	planned: ['in_progress', 'cancelled'],
	in_progress: ['completed', 'cancelled'],
	completed: [],
	cancelled: []
};

/** Business rule: may a production order move from `from` to `to`? */
export function canTransitionProduction(from: ProductionStatus, to: ProductionStatus): boolean {
	return PRODUCTION_TRANSITIONS[from].includes(to);
}

/** Business rule: are all steps done (and therefore the run may complete)? */
export function isProductionReadyToComplete(
	steps: readonly Pick<ProductionStep, 'status'>[]
): boolean {
	return steps.length > 0 && steps.every((step) => step.status === 'done');
}

/**
 * Ingredient demand for a production run, in the ingredient's stock unit.
 * Scales the recipe by `plannedQuantity / recipe.yieldQuantity` and rounds up
 * per line, mirroring how the shop floor actually measures.
 */
export function productionDemand(
	recipe: Pick<Recipe, 'yieldQuantity' | 'yieldUnit'>,
	lines: readonly Pick<RecipeLine, 'ingredientId' | 'quantity' | 'unit' | 'wastePercent'>[],
	plannedQuantity: number
): { ingredientId: EntityId; quantity: number; unit: Unit }[] {
	if (recipe.yieldQuantity <= 0) {
		throw new RangeError('recipe.yieldQuantity must be > 0');
	}
	const scale = plannedQuantity / recipe.yieldQuantity;

	return lines.map((line) => {
		const base = ingredientRequirement(line) * scale;
		return {
			ingredientId: line.ingredientId,
			quantity: Math.ceil(base * 1000) / 1000,
			unit: line.unit as Unit
		};
	});
}
