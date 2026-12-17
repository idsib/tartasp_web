import { liveQuery, type EntityTable } from 'dexie';
import { db } from '#lib/client/db/db.js';
import { enqueue } from '#lib/client/sync/engine.js';
import { uuid } from '#lib/core/ids.js';
import {
	computeInvoiceTotals,
	DEFAULT_INVOICE_SETTINGS,
	nextInvoiceNumber,
	type Invoice,
	type InvoiceLine,
	type InvoiceSettings,
	type InvoiceStatus,
	type InvoiceTotals
} from '#lib/domain/invoices/invoice.js';
import type { InvoiceInput, InvoiceLineInput } from '#lib/schemas/invoices.js';
import type { CustomerRow, OrderLineRow, OrderRow } from '#lib/client/orders/repository.js';

/**
 * Invoices repository (browser only).
 *
 * Same offline model as expenses: reads come from Dexie, writes are queued in
 * the outbox and reach Supabase on their own. The invoice total is always
 * derived from the lines cached here, never stored twice.
 */

export type InvoiceRow = {
	id: string;
	number: string | null;
	status: InvoiceStatus;
	order_id: string | null;
	customer_id: string | null;
	customer_name: string;
	customer_tax_id: string;
	customer_address: string;
	issued_at: string;
	shipping: number;
	vat_rate: number;
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type InvoiceLineRow = {
	id: string;
	invoice_id: string;
	delivery_note: string;
	line_date: string | null;
	description: string;
	quantity: number;
	unit_price: number;
	sort_order: number;
	deleted_at: string | null;
	created_at: string;
	updated_at: string;
};

export type InvoiceDetail = { invoice: Invoice; lines: InvoiceLine[] };
export type InvoiceOverview = { invoice: Invoice; totals: InvoiceTotals };
export type InvoiceDetailResult =
	{ state: 'ok'; detail: InvoiceDetail } | { state: 'missing' } | { state: 'deleted' };

/** A company order that can be imported into a new invoice. */
export type InvoiceOrderSource = {
	order: OrderRow;
	customer: CustomerRow;
	lines: OrderLineRow[];
};

const invoicesTable = db.invoices as unknown as EntityTable<InvoiceRow, 'id'>;
const invoiceLinesTable = db.invoice_lines as unknown as EntityTable<InvoiceLineRow, 'id'>;
const ordersTable = db.orders as unknown as EntityTable<OrderRow, 'id'>;
const orderLinesTable = db.order_lines as unknown as EntityTable<OrderLineRow, 'id'>;
const customersTable = db.customers as unknown as EntityTable<CustomerRow, 'id'>;

function toInvoice(row: InvoiceRow): Invoice {
	return {
		id: row.id,
		number: row.number,
		status: row.status,
		orderId: row.order_id,
		customerId: row.customer_id,
		customerName: row.customer_name,
		customerTaxId: row.customer_tax_id,
		customerAddress: row.customer_address,
		issuedAt: row.issued_at,
		shipping: row.shipping,
		vatRate: row.vat_rate,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		deletedAt: row.deleted_at
	};
}

function toLine(row: InvoiceLineRow): InvoiceLine {
	return {
		id: row.id,
		invoiceId: row.invoice_id,
		deliveryNote: row.delivery_note,
		lineDate: row.line_date,
		description: row.description,
		quantity: row.quantity,
		unitPrice: row.unit_price,
		sortOrder: row.sort_order,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		deletedAt: row.deleted_at
	};
}

function groupLines(rows: InvoiceLineRow[]): Map<string, InvoiceLine[]> {
	const byInvoice = new Map<string, InvoiceLine[]>();
	for (const row of rows) {
		if (row.deleted_at) continue;
		const list = byInvoice.get(row.invoice_id) ?? [];
		list.push(toLine(row));
		byInvoice.set(row.invoice_id, list);
	}
	for (const list of byInvoice.values()) {
		list.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
	}
	return byInvoice;
}

/** Every live invoice with its derived total, newest first. */
export function watchInvoicesOverview() {
	return liveQuery<InvoiceOverview[]>(async () => {
		const [invoices, lines] = await Promise.all([
			invoicesTable.toArray(),
			invoiceLinesTable.toArray()
		]);
		const linesByInvoice = groupLines(lines);

		return invoices
			.filter((row) => !row.deleted_at)
			.map((row) => {
				const invoice = toInvoice(row);
				return {
					invoice,
					totals: computeInvoiceTotals(
						linesByInvoice.get(invoice.id) ?? [],
						invoice.shipping,
						invoice.vatRate
					)
				};
			})
			.sort(
				(a, b) =>
					b.invoice.issuedAt.localeCompare(a.invoice.issuedAt) ||
					b.invoice.createdAt.localeCompare(a.invoice.createdAt)
			);
	});
}

/** Numbers taken by live invoices. Deleted ones free their number. */
export function watchInvoiceNumbers() {
	return liveQuery<(string | null)[]>(async () =>
		(await invoicesTable.toArray()).filter((row) => !row.deleted_at).map((row) => row.number)
	);
}

/** One invoice and its live lines, for the form and the PDF. */
export function watchInvoice(invoiceId: string) {
	return liveQuery<InvoiceDetailResult>(async () => {
		const row = await invoicesTable.get(invoiceId);
		if (!row) return { state: 'missing' };
		if (row.deleted_at) return { state: 'deleted' };

		const lines = await invoiceLinesTable.where('invoice_id').equals(invoiceId).toArray();
		return {
			state: 'ok',
			detail: { invoice: toInvoice(row), lines: groupLines(lines).get(invoiceId) ?? [] }
		};
	});
}

/** Company orders available for import. Copies data; never mutates the order. */
export function watchInvoiceOrderSources() {
	return liveQuery<InvoiceOrderSource[]>(async () => {
		const [orders, customers, lines] = await Promise.all([
			ordersTable.toArray(),
			customersTable.toArray(),
			orderLinesTable.toArray()
		]);
		const customersById = new Map(customers.map((customer) => [customer.id, customer]));
		const linesByOrder = new Map<string, OrderLineRow[]>();
		for (const line of lines) {
			if (line.deleted_at) continue;
			const list = linesByOrder.get(line.order_id) ?? [];
			list.push(line);
			linesByOrder.set(line.order_id, list);
		}

		return orders
			.filter((order) => !order.deleted_at && order.status !== 'cancelled')
			.map((order) => {
				const customer = customersById.get(order.customer_id);
				if (!customer || customer.deleted_at || customer.kind !== 'company') return null;
				return {
					order,
					customer,
					lines: (linesByOrder.get(order.id) ?? []).sort((a, b) =>
						a.created_at.localeCompare(b.created_at)
					)
				};
			})
			.filter((source): source is InvoiceOrderSource => source !== null)
			.sort((a, b) => b.order.delivery_date.localeCompare(a.order.delivery_date));
	});
}

function lineValues(line: InvoiceLineInput, sortOrder: number) {
	return {
		delivery_note: line.deliveryNote.trim(),
		line_date: line.lineDate || null,
		description: line.description.trim(),
		quantity: line.quantity,
		unit_price: line.unitPrice,
		sort_order: sortOrder
	};
}

/** Replace a draft's lines: old rows become tombstones, new rows are inserted. */
async function replaceLines(invoiceId: string, lines: InvoiceLineInput[], now: string) {
	const existing = await invoiceLinesTable.where('invoice_id').equals(invoiceId).toArray();
	for (const row of existing) {
		if (row.deleted_at) continue;
		await invoiceLinesTable.update(row.id, { deleted_at: now, updated_at: now });
		await enqueue({
			entityId: row.id,
			table: 'invoice_lines',
			op: 'update',
			payload: { deleted_at: now }
		});
	}

	for (const [index, line] of lines.entries()) {
		const row: InvoiceLineRow = {
			id: uuid(),
			invoice_id: invoiceId,
			...lineValues(line, index),
			deleted_at: null,
			created_at: now,
			updated_at: now
		};
		await invoiceLinesTable.put(row);
		await enqueue({
			entityId: row.id,
			table: 'invoice_lines',
			op: 'insert',
			payload: { ...row }
		});
	}
}

/**
 * Create or update a draft.
 *
 * A draft may carry a manual number; an untouched one stays null and
 * `issueInvoice()` assigns the next free number, so an abandoned draft never
 * leaves a gap in the issued sequence. An issued invoice is immutable:
 * corrections are a new invoice.
 */
export async function saveInvoice(
	input: InvoiceInput,
	options: { id?: string | null } = {}
): Promise<Invoice> {
	const now = new Date().toISOString();
	const id = options.id ?? uuid();
	const existing = options.id ? await invoicesTable.get(options.id) : undefined;
	// An id that is not in Dexie is not a new draft: it may be an issued
	// invoice this device has not pulled yet, and an upsert would overwrite it.
	if (options.id && !existing) {
		throw new Error(
			'La factura no está disponible en este dispositivo. Sincroniza y vuelve a abrirla.'
		);
	}
	if (existing?.deleted_at) throw new Error('La factura está eliminada.');
	if (existing?.status === 'issued') throw new Error('Una factura emitida no se puede modificar.');

	const number =
		input.number === undefined ? (existing?.number ?? null) : input.number?.trim() || null;
	if (number) {
		const taken = await invoicesTable.where('number').equals(number).toArray();
		if (taken.some((row) => !row.deleted_at && row.id !== id)) {
			throw new Error(`Ya existe una factura con el número ${number}.`);
		}
	}

	const row: InvoiceRow = {
		id,
		number,
		// Only `issueInvoice()` may issue: it is the one path that assigns a number.
		status: 'draft',
		order_id: input.orderId ?? null,
		customer_id: input.customerId ?? null,
		customer_name: input.customerName,
		customer_tax_id: input.customerTaxId,
		customer_address: input.customerAddress,
		issued_at: input.issuedAt,
		shipping: input.shipping,
		vat_rate: input.vatRate,
		deleted_at: null,
		created_at: existing?.created_at ?? now,
		updated_at: now
	};

	await invoicesTable.put(row);
	await enqueue({
		entityId: id,
		table: 'invoices',
		op: existing ? 'update' : 'insert',
		payload: existing
			? {
					number: row.number,
					status: row.status,
					order_id: row.order_id,
					customer_id: row.customer_id,
					customer_name: row.customer_name,
					customer_tax_id: row.customer_tax_id,
					customer_address: row.customer_address,
					issued_at: row.issued_at,
					shipping: row.shipping,
					vat_rate: row.vat_rate
				}
			: { ...row }
	});

	await replaceLines(id, input.lines, now);
	return toInvoice(row);
}

/** Freeze a draft: assign its number if needed and mark it issued. */
export async function issueInvoice(invoiceId: string): Promise<Invoice> {
	const row = await invoicesTable.get(invoiceId);
	if (!row) throw new Error('La factura no existe.');
	if (row.deleted_at) throw new Error('La factura está eliminada.');
	if (row.status === 'issued') return toInvoice(row);

	const now = new Date().toISOString();
	const year = Number.parseInt(row.issued_at.slice(0, 4), 10);
	const number =
		row.number ??
		nextInvoiceNumber(
			(await invoicesTable.toArray()).filter((item) => !item.deleted_at).map((item) => item.number),
			year
		);

	await invoicesTable.update(invoiceId, { status: 'issued', number, updated_at: now });
	await enqueue({
		entityId: invoiceId,
		table: 'invoices',
		op: 'update',
		payload: { status: 'issued', number }
	});

	return toInvoice({ ...row, status: 'issued', number, updated_at: now });
}

/**
 * Delete an invoice, draft or issued. Soft delete, like every synced table:
 * the row disappears everywhere, its number is free again for the next
 * invoice, and the audit log keeps who deleted it. The lines stay attached to
 * the tombstone (an issued invoice's lines cannot change), and every read
 * skips them.
 */
export async function deleteInvoice(invoiceId: string): Promise<void> {
	const row = await invoicesTable.get(invoiceId);
	if (!row) throw new Error('La factura no existe en este dispositivo.');
	if (row.deleted_at) return;

	const now = new Date().toISOString();
	await invoicesTable.update(invoiceId, { deleted_at: now, updated_at: now });
	await enqueue({
		entityId: invoiceId,
		table: 'invoices',
		op: 'update',
		payload: { deleted_at: now }
	});
}

const SETTINGS_KEY = 'tartaspaola.invoiceSettings';

/**
 * Issuer details are a per-device setting.
 *
 * shortcut: localStorage, so a second tablet keeps its own copy, and an
 * issued invoice re-renders with the settings current at download time. Move
 * to the existing app_settings table (shared, permissioned) and/or snapshot
 * them per invoice when several devices must invoice identically.
 */
export function loadInvoiceSettings(): InvoiceSettings {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_INVOICE_SETTINGS };
	try {
		const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<
			Record<keyof InvoiceSettings, unknown>
		>;
		const text = (value: unknown, fallback: string) =>
			typeof value === 'string' && value.trim() ? value : fallback;
		return {
			phone: text(stored.phone, DEFAULT_INVOICE_SETTINGS.phone),
			ownerName: text(stored.ownerName, DEFAULT_INVOICE_SETTINGS.ownerName),
			email: text(stored.email, DEFAULT_INVOICE_SETTINGS.email),
			taxId: text(stored.taxId, DEFAULT_INVOICE_SETTINGS.taxId),
			iban: text(stored.iban, DEFAULT_INVOICE_SETTINGS.iban)
		};
	} catch {
		return { ...DEFAULT_INVOICE_SETTINGS };
	}
}

export function saveInvoiceSettings(settings: InvoiceSettings): void {
	if (typeof localStorage === 'undefined') return;
	localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
