import type { EntityId, IsoTimestamp, SyncedEntity } from '../shared/entities.js';

/**
 * Catalog domain: what the bakery sells and how it is made.
 *
 * `products` are sellable finished goods (tartas, pasteles, porciones);
 * `recipes` are the bill of materials that links a product to its ingredients.
 * Keeping recipes **versioned** means an order placed last month still prices
 * against the recipe that was in force then.
 */

export type ProductKind = 'cake' | 'tart' | 'pastry' | 'semi_elaborated' | 'beverage' | 'other';

export type Category = SyncedEntity & {
	name: string;
	slug: string;
	parentId: EntityId | null;
	/** Manual ordering within a level. */
	sortOrder: number;
	/** Free-form icon/emoji key used by the UI. */
	icon?: string;
};

export type Product = SyncedEntity & {
	sku: string;
	name: string;
	description?: string;
	categoryId: EntityId | null;
	kind: ProductKind;
	/** Sale price in minor units, tax-exclusive unless stated otherwise. */
	price: number;
	/** VAT rate in percent, e.g. 10 for reduced rate in Spain. */
	taxRate: number;
	/** How many units one production batch yields. */
	batchSize: number;
	/** Reference to the recipe currently in force, if any. */
	activeRecipeId: EntityId | null;
	imageUrl: string | null;
	/** Requires refrigeration; drives the stock and delivery checklist. */
	needsColdChain: boolean;
	active: boolean;
};

export type Recipe = SyncedEntity & {
	productId: EntityId;
	name: string;
	/** Monotonically increasing version, 1-based. */
	version: number;
	/** Quantity of `yieldUnit` this recipe produces in one batch. */
	yieldQuantity: number;
	yieldUnit: string;
	/** Ordered preparation notes, rendered as numbered steps in production. */
	instructions: string[] | null;
	/** Minutes of active preparation time. */
	prepMinutes: number | null;
	isActive: boolean;
};

/** One ingredient line of a recipe. */
export type RecipeLine = SyncedEntity & {
	recipeId: EntityId;
	ingredientId: EntityId;
	/** Quantity in the ingredient's stock unit. */
	quantity: number;
	unit: string;
	/** Process loss allowance in percent, applied before consumption. */
	wastePercent: number;
	sortOrder: number;
};

/**
 * Business rule: total ingredient requirement for a recipe, including waste.
 * Used both by the production screen and by the inventory impact preview.
 */
export function ingredientRequirement(line: Pick<RecipeLine, 'quantity' | 'wastePercent'>): number {
	const base = Math.max(0, line.quantity);
	const withWaste = base * (1 + Math.max(0, line.wastePercent) / 100);
	// Round up: an incomplete gram still has to be taken from stock.
	return Math.ceil(withWaste * 1000) / 1000;
}

/**
 * Business rule: how many batches of a recipe are needed to cover a quantity.
 * Rounds up — you cannot bake half a batch.
 */
export function batchesFor(recipe: Pick<Recipe, 'yieldQuantity'>, needed: number): number {
	if (recipe.yieldQuantity <= 0) {
		throw new RangeError('recipe.yieldQuantity must be > 0');
	}
	return Math.ceil(Math.max(0, needed) / recipe.yieldQuantity);
}

/**
 * Business rule: sale price of a product, tax-exclusive, rounded to cents.
 * Centralised so discounts and future price lists have one place to hook into.
 */
export function salePrice(product: Pick<Product, 'price'>, quantity: number): number {
	if (!Number.isInteger(product.price)) {
		throw new TypeError('product.price must be an integer (cents)');
	}
	return product.price * Math.max(0, quantity);
}

/**
 * Business rule: VAT amount in minor units for a tax-exclusive subtotal.
 */
export function vatAmount(net: number, taxRatePercent: number): number {
	return Math.round((net * Math.max(0, taxRatePercent)) / 100);
}

/** Latest active recipe among several versions of the same product. */
export function latestRecipe(recipes: readonly Recipe[]): Recipe | null {
	const active = recipes.filter((recipe) => recipe.isActive);
	if (active.length === 0) return null;
	return active.reduce((latest, current) => (current.version > latest.version ? current : latest));
}

/** Placeholder for a future image URL resolver, kept typed and explicit. */
export function productImageFallback(): IsoTimestamp {
	return new Date().toISOString();
}
