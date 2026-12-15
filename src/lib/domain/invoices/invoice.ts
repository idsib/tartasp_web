import type { EntityId, IsoDate, SyncedEntity } from '../shared/entities.js';

/**
 * Invoices domain: the documents that turn a company order into a legal bill.
 *
 * Money stays in integer minor units (cents) like the rest of the app. Totals
 * are never stored: they are recomputed from the lines, shipping and VAT rate,
 * so a stale cached total can never disagree with the document.
 */

export type InvoiceStatus = 'draft' | 'issued';

export type Invoice = SyncedEntity & {
	/** `F-2026/001`; assigned when issued, unique in PostgreSQL. */
	number: string | null;
	status: InvoiceStatus;
	/** Source order, when the invoice was created from one. */
	orderId: EntityId | null;
	customerId: EntityId | null;
	customerName: string;
	customerTaxId: string;
	customerAddress: string;
	issuedAt: IsoDate;
	/** Shipping and handling in minor units. */
	shipping: number;
	/** VAT percentage, e.g. 10 for 10%. Editable per invoice. */
	vatRate: number;
};

export type InvoiceLine = SyncedEntity & {
	invoiceId: EntityId;
	/** Delivery note (the order code) printed on this row. */
	deliveryNote: string;
	lineDate: IsoDate | null;
	description: string;
	quantity: number;
	/** Unit price in minor units. */
	unitPrice: number;
	sortOrder: number;
};

export type InvoiceTotals = {
	linesTotal: number;
	shipping: number;
	/** Base imponible: lines + shipping. */
	subtotal: number;
	vatAmount: number;
	total: number;
};

/** Company data preconfigured on every invoice. Phone, owner and email are settings. */
export const INVOICE_ISSUER = {
	name: 'TARTAS PAOLA MADRID',
	addressLine1: 'C/. Timoteo Domingo,18',
	addressLine2: '28017 Madrid'
} as const;

/** Fields the shop configures once and reuses on every invoice. */
export type InvoiceSettings = {
	phone: string;
	ownerName: string;
	email: string;
	/** Issuer's CIF/NIF printed in the invoice box; empty until configured. */
	taxId: string;
	iban: string;
	bizum: string;
};

/** Common Spanish pastry VAT; the form lets the user pick 0, 4, 10 or 21. */
export const DEFAULT_INVOICE_VAT_RATE = 10;

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
	phone: '',
	// Provided by the owner. The rest stay empty until configured.
	ownerName: 'Sandra Camila Ojeda Cafferata',
	email: '',
	taxId: '',
	iban: '',
	bizum: ''
};

/** Rows that fit on an A4 page; shared by the live preview and the PDF. */
export const INVOICE_FIRST_PAGE_ROWS = 18;
export const INVOICE_NEXT_PAGE_ROWS = 30;

export function computeInvoiceLineTotal(line: Pick<InvoiceLine, 'quantity' | 'unitPrice'>): number {
	return Math.round(Math.max(0, line.quantity) * Math.max(0, line.unitPrice));
}

export function computeInvoiceTotals(
	lines: readonly Pick<InvoiceLine, 'quantity' | 'unitPrice'>[],
	shipping: number,
	vatRate: number
): InvoiceTotals {
	const linesTotal = lines.reduce((sum, line) => sum + computeInvoiceLineTotal(line), 0);
	const shippingAmount = Math.max(0, Math.round(shipping));
	const subtotal = linesTotal + shippingAmount;
	const rate = Math.max(0, vatRate);
	const vatAmount = Math.round((subtotal * rate) / 100);

	return { linesTotal, shipping: shippingAmount, subtotal, vatAmount, total: subtotal + vatAmount };
}

/** Year encoded in an invoice number, used to keep the sequence per year. */
export function parseInvoiceNumber(
	number: string | null
): { year: number; sequence: number } | null {
	const match = number ? /^F-(\d{4})\/(\d+)$/.exec(number) : null;
	if (!match) return null;
	const year = Number.parseInt(match[1] ?? '', 10);
	const sequence = Number.parseInt(match[2] ?? '', 10);
	return Number.isInteger(year) && Number.isInteger(sequence) && sequence > 0
		? { year, sequence }
		: null;
}

/**
 * Next free number for a year: `F-2026/001`.
 *
 * Deleted invoices are not passed in, so the gap they leave is filled again:
 * after deleting 001, the next invoice is 001.
 *
 * shortcut: computed from the invoices cached on this device. Two devices
 * issuing the same second can pick the same number; the UNIQUE index rejects
 * the second one and the sync banner shows it. Move numbering to a server
 * sequence if concurrent issuing becomes real.
 */
export function nextInvoiceNumber(
	existingNumbers: readonly (string | null)[],
	year: number
): string {
	const used = new Set<number>();
	for (const number of existingNumbers) {
		const parsed = parseInvoiceNumber(number);
		if (parsed?.year === year) used.add(parsed.sequence);
	}
	let sequence = 1;
	while (used.has(sequence)) sequence++;
	return `F-${year}/${String(sequence).padStart(3, '0')}`;
}

/** Filesystem-safe download name, e.g. `Factura-F-2026-001-Empresa.pdf`. */
export function invoiceFileName(
	invoice: Pick<Invoice, 'number' | 'customerName' | 'issuedAt'>
): string {
	const number = (invoice.number ?? `F-${invoice.issuedAt.slice(0, 4)}-borrador`).replace(
		/[^A-Za-z0-9-]+/g,
		'-'
	);
	const customer =
		invoice.customerName
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^A-Za-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 40) || 'Cliente';
	return `Factura-${number}-${customer}.pdf`;
}

/** Split lines into the pages the preview and the PDF will draw. */
export function paginateInvoiceLines<T>(lines: readonly T[]): T[][] {
	if (lines.length === 0) return [[]];
	const pages = [lines.slice(0, INVOICE_FIRST_PAGE_ROWS)];
	for (let index = INVOICE_FIRST_PAGE_ROWS; index < lines.length; index += INVOICE_NEXT_PAGE_ROWS) {
		pages.push(lines.slice(index, index + INVOICE_NEXT_PAGE_ROWS));
	}
	return pages;
}

/** Uppercase first letter without touching the rest. */
function capitalized(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "uno" becomes "un" and "veintiuno" becomes "veintiún" before a noun. */
function apocopate(text: string): string {
	return text.replace(/veintiuno$/, 'veintiún').replace(/(^|\s)uno$/, '$1un');
}

const UNITS = [
	'cero',
	'uno',
	'dos',
	'tres',
	'cuatro',
	'cinco',
	'seis',
	'siete',
	'ocho',
	'nueve',
	'diez',
	'once',
	'doce',
	'trece',
	'catorce',
	'quince',
	'dieciséis',
	'diecisiete',
	'dieciocho',
	'diecinueve',
	'veinte',
	'veintiuno',
	'veintidós',
	'veintitrés',
	'veinticuatro',
	'veinticinco',
	'veintiséis',
	'veintisiete',
	'veintiocho',
	'veintinueve'
] as const;

const TENS = [
	'',
	'',
	'',
	'treinta',
	'cuarenta',
	'cincuenta',
	'sesenta',
	'setenta',
	'ochenta',
	'noventa'
] as const;

const HUNDREDS = [
	'',
	'ciento',
	'doscientos',
	'trescientos',
	'cuatrocientos',
	'quinientos',
	'seiscientos',
	'setecientos',
	'ochocientos',
	'novecientos'
] as const;

function underOneHundred(value: number): string {
	if (value < 30) return UNITS[value] ?? '';
	const tens = TENS[Math.floor(value / 10)] ?? '';
	const unit = value % 10;
	return unit === 0 ? tens : `${tens} y ${UNITS[unit]}`;
}

function underOneThousand(value: number): string {
	if (value === 0) return 'cero';
	if (value === 100) return 'cien';
	const hundreds = Math.floor(value / 100);
	const rest = value % 100;
	const head = HUNDREDS[hundreds] ?? '';
	return [head, rest === 0 ? '' : underOneHundred(rest)].filter(Boolean).join(' ');
}

function integerInWords(value: number): string {
	if (value < 1000) return underOneThousand(value);
	if (value < 1_000_000) {
		const thousands = Math.floor(value / 1000);
		const rest = value % 1000;
		const head = thousands === 1 ? 'mil' : `${apocopate(underOneThousand(thousands))} mil`;
		return rest === 0 ? head : `${head} ${underOneThousand(rest)}`;
	}
	const millions = Math.floor(value / 1_000_000);
	const rest = value % 1_000_000;
	const head = millions === 1 ? 'un millón' : `${apocopate(integerInWords(millions))} millones`;
	return rest === 0 ? head : `${head} ${integerInWords(rest)}`;
}

/** Total in Spanish words: "Doscientos cuarenta y seis euros con cuarenta céntimos". */
export function amountInWords(total: number): string {
	const safe = Math.max(0, Math.round(total));
	const euros = Math.floor(safe / 100);
	const cents = safe % 100;

	// "Un millón de euros", but "un millón doscientos mil euros".
	const link = euros >= 1_000_000 && euros % 1_000_000 === 0 ? ' de' : '';
	let text = `${apocopate(integerInWords(euros))}${link} ${euros === 1 ? 'euro' : 'euros'}`;
	if (cents > 0) {
		text += ` con ${apocopate(integerInWords(cents))} ${cents === 1 ? 'céntimo' : 'céntimos'}`;
	}
	return capitalized(text);
}
