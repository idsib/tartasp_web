import { describe, expect, it } from 'vitest';
import {
	amountInWords,
	computeInvoiceLineTotal,
	computeInvoiceTotals,
	invoiceFileName,
	nextInvoiceNumber,
	paginateInvoiceLines,
	parseInvoiceNumber
} from '#lib/domain/invoices/invoice.js';
import { invoiceInputSchema } from '#lib/schemas/invoices.js';

describe('invoice money', () => {
	it('multiplies quantity by unit price in cents', () => {
		expect(computeInvoiceLineTotal({ quantity: 3, unitPrice: 2800 })).toBe(8400);
		expect(computeInvoiceLineTotal({ quantity: 0, unitPrice: 2800 })).toBe(0);
		expect(computeInvoiceLineTotal({ quantity: 1, unitPrice: 0 })).toBe(0);
	});

	it('applies shipping before VAT and rounds the tax to the cent', () => {
		const totals = computeInvoiceTotals(
			[
				{ quantity: 2, unitPrice: 2800 },
				{ quantity: 1, unitPrice: 1200 }
			],
			500,
			10
		);

		expect(totals).toEqual({
			linesTotal: 6800,
			shipping: 500,
			subtotal: 7300,
			vatAmount: 730,
			total: 8030
		});
	});

	it('rounds half-up VAT and supports a zero rate', () => {
		expect(computeInvoiceTotals([{ quantity: 1, unitPrice: 12345 }], 0, 21)).toEqual({
			linesTotal: 12345,
			shipping: 0,
			subtotal: 12345,
			vatAmount: 2592,
			total: 14937
		});
		expect(computeInvoiceTotals([{ quantity: 1, unitPrice: 12345 }], 0, 0).vatAmount).toBe(0);
	});

	it('ignores negative shipping instead of subtracting it', () => {
		const totals = computeInvoiceTotals([{ quantity: 1, unitPrice: 1000 }], -500, 0);
		expect(totals.shipping).toBe(0);
		expect(totals.total).toBe(1000);
	});
});

describe('invoice numbering', () => {
	it('reads the year and sequence of a valid number', () => {
		expect(parseInvoiceNumber('F-2026/065')).toEqual({ year: 2026, sequence: 65 });
		expect(parseInvoiceNumber('F-26/65')).toBeNull();
		expect(parseInvoiceNumber('PED-2026-00001')).toBeNull();
		expect(parseInvoiceNumber(null)).toBeNull();
	});

	it('fills the lowest free sequence of the same year only', () => {
		const existing = ['F-2026/002', 'F-2026/010', 'F-2025/099', null, 'F-2026/003'];
		expect(nextInvoiceNumber(existing, 2026)).toBe('F-2026/001');
		expect(nextInvoiceNumber(existing, 2027)).toBe('F-2027/001');
		expect(nextInvoiceNumber([], 2026)).toBe('F-2026/001');
		expect(nextInvoiceNumber(['F-2026/001', 'F-2026/003'], 2026)).toBe('F-2026/002');
		expect(nextInvoiceNumber(['F-2026/001', 'F-2026/002'], 2026)).toBe('F-2026/003');
	});
});

describe('invoice PDF helpers', () => {
	it('writes the total in Spanish words', () => {
		expect(amountInWords(0)).toBe('Cero euros');
		expect(amountInWords(100)).toBe('Un euro');
		expect(amountInWords(2100)).toBe('Veintiún euros');
		expect(amountInWords(24640)).toBe('Doscientos cuarenta y seis euros con cuarenta céntimos');
		expect(amountInWords(12101)).toBe('Ciento veintiún euros con un céntimo');
		expect(amountInWords(100000)).toBe('Mil euros');
		expect(amountInWords(100000000)).toBe('Un millón de euros');
		expect(amountInWords(200000000)).toBe('Dos millones de euros');
		expect(amountInWords(150000000)).toBe('Un millón quinientos mil euros');
	});

	it('builds an identifiable, accent-free filename', () => {
		expect(
			invoiceFileName({
				number: 'F-2026/001',
				customerName: 'Empresa Ñandú, S.L.',
				issuedAt: '2026-12-14'
			})
		).toBe('Factura-F-2026-001-Empresa-Nandu-S-L.pdf');
	});

	it('paginates 18 rows on the first page and 30 after it', () => {
		const lines = Array.from({ length: 49 }, (_, index) => index);
		const pages = paginateInvoiceLines(lines);
		expect(pages.map((page) => page.length)).toEqual([18, 30, 1]);
		expect(paginateInvoiceLines([])).toEqual([[]]);
	});
});

describe('invoice input schema', () => {
	const valid = {
		customerName: 'Empresa S.L.',
		customerTaxId: 'B12345678',
		customerAddress: 'Calle Mayor 1, Madrid',
		issuedAt: '2026-12-14',
		shipping: 0,
		vatRate: 10,
		lines: [
			{
				deliveryNote: 'PED-2026-00001',
				lineDate: '2026-12-10',
				description: 'Tarta de tres leches',
				quantity: 2,
				unitPrice: 2800
			}
		]
	};

	it('accepts a complete invoice', () => {
		expect(invoiceInputSchema.safeParse(valid).success).toBe(true);
	});

	it('rejects an invoice without lines or with a fractional quantity', () => {
		expect(invoiceInputSchema.safeParse({ ...valid, lines: [] }).success).toBe(false);
		expect(
			invoiceInputSchema.safeParse({
				...valid,
				lines: [{ ...valid.lines[0], quantity: 1.5 }]
			}).success
		).toBe(false);
	});

	it('accepts a custom or automatic invoice number, but not a blank or huge one', () => {
		expect(invoiceInputSchema.safeParse({ ...valid, number: 'EXT-2026-42' }).success).toBe(true);
		expect(invoiceInputSchema.safeParse({ ...valid, number: null }).success).toBe(true);
		expect(invoiceInputSchema.safeParse({ ...valid, number: '   ' }).success).toBe(false);
		expect(invoiceInputSchema.safeParse({ ...valid, number: 'x'.repeat(61) }).success).toBe(false);
	});

	it('rejects a VAT rate outside 0..100 and a negative price', () => {
		expect(invoiceInputSchema.safeParse({ ...valid, vatRate: 101 }).success).toBe(false);
		expect(invoiceInputSchema.safeParse({ ...valid, vatRate: -1 }).success).toBe(false);
		expect(
			invoiceInputSchema.safeParse({
				...valid,
				lines: [{ ...valid.lines[0], unitPrice: -1 }]
			}).success
		).toBe(false);
	});
});
