import Dexie, { type EntityTable } from 'dexie';
import type {
	Ingredient,
	StockBalance,
	StockMovement,
	WasteReason
} from '#lib/domain/inventory/stock.js';
import type { Product, Recipe, RecipeLine, Category } from '#lib/domain/catalog/product.js';
import type { Customer, Order, OrderLine, Payment } from '#lib/domain/orders/order.js';
import type { ProductionOrder, ProductionStep } from '#lib/domain/production/production.js';
import type { Staff, WorkLog, Absence } from '#lib/domain/workers/staff.js';
import type { Expense } from '#lib/domain/expenses/expense.js';
import type { Invoice, InvoiceLine } from '#lib/domain/invoices/invoice.js';
import type { Warehouses } from '#lib/client/db/schema.js';

/**
 * Local cache in IndexedDB.
 *
 * Design: the local store mirrors the PostgreSQL domain tables (same field
 * names, same units, same money convention). That symmetry is what makes the
 * sync engine a mechanical copy instead of a translation layer — every bug in
 * a mapping layer here would be a bug in business logic somewhere else.
 *
 * Writes go through the outbox (`sync_queue`) and are replayed to Supabase.
 * Reads come from here, which is why it is populated by the sync engine.
 */

/**
 * `rejected`: the server refused the write for good (a constraint, a guard
 * trigger, RLS). Retrying cannot succeed, so it is kept for the record but no
 * longer replayed or counted as pending.
 */
export type OutboxStatus = 'pending' | 'in_flight' | 'failed' | 'done' | 'rejected';

export type OutboxEntry = {
	id?: number;
	/** Client-generated UUID of the entity being written. */
	entityId: string;
	/** Table name in both Dexie and PostgreSQL. */
	table: string;
	/** Mutation type; upserts are the common case for the offline queue. */
	op: 'insert' | 'update' | 'delete';
	/** Row payload in the same shape as PostgreSQL (snake_case). */
	payload: Record<string, unknown>;
	status: OutboxStatus;
	/** Incremented on every retry, capped by the sync engine. */
	attempts: number;
	/** Last error message, shown in the sync banner. */
	lastError: string | null;
	createdAt: string;
};

export type SyncCursor = {
	id: 'sync_cursor';
	/** ISO timestamp of the newest row we have pulled, per table. */
	lastPulledAt: Record<string, string>;
	updatedAt: string;
};

/** Every table that participates in synchronisation. */
export const SYNCED_TABLES = [
	'categories',
	'products',
	'ingredients',
	'recipes',
	'recipe_lines',
	'warehouses',
	'stock_balances',
	'stock_movements',
	'waste_reasons',
	'customers',
	'orders',
	'order_lines',
	'payments',
	'production_orders',
	'production_steps',
	'staff',
	'work_logs',
	'absences',
	'expenses',
	'invoices',
	'invoice_lines'
] as const;

export type SyncedTableName = (typeof SYNCED_TABLES)[number];

/**
 * `stock_balances` has a composite primary key in PostgreSQL, which IndexedDB
 * cannot express. Locally the key is materialised as `id` (see `balanceId()`)
 * so the table still participates in the generic sync engine.
 */
export type StockBalanceRow = StockBalance & { id: string };

class TartasPaolaDatabase extends Dexie {
	// Typed accessors. `EntityTable` means the primary key is `id` and Dexie
	// infers the row type from it — no manual schema duplication.
	categories!: EntityTable<Category, 'id'>;
	products!: EntityTable<Product, 'id'>;
	ingredients!: EntityTable<Ingredient, 'id'>;
	recipes!: EntityTable<Recipe, 'id'>;
	recipe_lines!: EntityTable<RecipeLine, 'id'>;
	warehouses!: EntityTable<Warehouses, 'id'>;
	stock_balances!: EntityTable<StockBalanceRow, 'id'>;
	stock_movements!: EntityTable<StockMovement, 'id'>;
	waste_reasons!: EntityTable<WasteReason, 'id'>;
	customers!: EntityTable<Customer, 'id'>;
	orders!: EntityTable<Order, 'id'>;
	order_lines!: EntityTable<OrderLine, 'id'>;
	payments!: EntityTable<Payment, 'id'>;
	production_orders!: EntityTable<ProductionOrder, 'id'>;
	production_steps!: EntityTable<ProductionStep, 'id'>;
	staff!: EntityTable<Staff, 'id'>;
	work_logs!: EntityTable<WorkLog, 'id'>;
	absences!: EntityTable<Absence, 'id'>;
	expenses!: EntityTable<Expense, 'id'>;
	invoices!: EntityTable<Invoice, 'id'>;
	invoice_lines!: EntityTable<InvoiceLine, 'id'>;

	sync_queue!: EntityTable<OutboxEntry, 'id'>;
	sync_cursor!: EntityTable<SyncCursor, 'id'>;

	constructor() {
		super('tartaspaola');

		// Indexes are declared explicitly: IndexedDB only indexes what you ask
		// for, and getting this wrong is the usual reason a mobile app feels slow.
		this.version(1).stores({
			categories: 'id, slug, parent_id, sort_order',
			products: 'id, sku, name, category_id, kind, active, active_recipe_id',
			ingredients: 'id, sku, name, category_id, barcode, active, unit',
			recipes: 'id, product_id, version, is_active',
			recipe_lines: 'id, recipe_id, ingredient_id, sort_order',
			warehouses: 'id, code, is_default',
			stock_balances: 'id, [ingredient_id+warehouse_id], ingredient_id, warehouse_id',
			stock_movements: 'id, ingredient_id, warehouse_id, type, occurred_at, ref_id',
			waste_reasons: 'id, code',
			customers: 'id, name, phone, kind',
			orders: 'id, code, customer_id, status, delivery_date, channel',
			order_lines: 'id, order_id, product_id',
			payments: 'id, order_id, paid_at',
			production_orders: 'id, code, product_id, status, scheduled_for, order_id',
			production_steps: 'id, production_order_id, seq, assigned_to, status',
			staff: 'id, code, full_name, role_id, profile_id, active',
			work_logs: 'id, staff_id, work_date, status',
			absences: 'id, staff_id, date',
			// Outbox: queried by status, so that index matters.
			sync_queue: '++id, entity_id, table, status, createdAt',
			// Single row, keyed by a constant id.
			sync_cursor: 'id'
		});

		this.version(2).stores({
			expenses: 'id, purchased_at, supplier_name, deleted_at'
		});

		this.version(3).stores({
			sync_queue: '++id, entityId, table, status, createdAt'
		});

		this.version(4).stores({
			invoices: 'id, number, status, issued_at, customer_name, deleted_at',
			invoice_lines: 'id, invoice_id, sort_order, deleted_at'
		});
	}
}

export const db = new TartasPaolaDatabase();

/** Convenience accessor for the singleton sync cursor. */
export async function getSyncCursor(): Promise<SyncCursor> {
	const existing = await db.sync_cursor.get('sync_cursor');
	if (existing) return existing;
	const fresh: SyncCursor = {
		id: 'sync_cursor',
		lastPulledAt: {},
		updatedAt: new Date().toISOString()
	};
	await db.sync_cursor.put(fresh);
	return fresh;
}
