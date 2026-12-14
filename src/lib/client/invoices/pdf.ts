import type { jsPDF as JsPdf } from 'jspdf';
import {
	amountInWords,
	computeInvoiceLineTotal,
	computeInvoiceTotals,
	INVOICE_ISSUER,
	invoiceFileName,
	paginateInvoiceLines,
	type Invoice,
	type InvoiceLine,
	type InvoiceSettings
} from '#lib/domain/invoices/invoice.js';

/**
 * Real A4 PDF for an invoice, drawn with jsPDF (vector text, not a screenshot).
 *
 * The layout mirrors `invoice-preview.svelte` millimetre by millimetre, and
 * both share the same totals and page split. jsPDF's core Helvetica supports
 * Spanish accents and the euro sign through WinAnsi encoding.
 */

const MARGIN_X = 12;
const CONTENT_W = 186;
const TABLE_TOP_FIRST = 87;
const TABLE_TOP_NEXT = 32;
const TABLE_BOTTOM = 246;
const ROW_HEIGHT = 6.4;
const HEADER_HEIGHT = 7;
const COLUMN_WIDTHS = [24, 18, 76, 18, 25, 25] as const;
const COLUMN_X = [12, 36, 54, 130, 148, 173] as const;

const moneyFormatter = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

function money(cents: number): string {
	return moneyFormatter.format(cents / 100).replace(/\u00a0/g, ' ');
}

function formatDate(iso: string | null | undefined): string {
	if (!iso) return '';
	const [year, month, day] = iso.split('-');
	return `${day}/${month}/${year}`;
}

type Doc = JsPdf;

function fit(doc: Doc, text: string, maxWidth: number): string {
	if (doc.getTextWidth(text) <= maxWidth) return text;
	let cut = text;
	while (cut.length > 0 && doc.getTextWidth(`${cut}…`) > maxWidth) cut = cut.slice(0, -1);
	return `${cut}…`;
}

function drawPageHeader(doc: Doc, invoice: Invoice, settings: InvoiceSettings, first: boolean) {
	doc.setDrawColor(51, 51, 51);
	doc.setFillColor(255, 255, 255);
	doc.setTextColor(17, 17, 17);

	if (first) {
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(13);
		doc.text(INVOICE_ISSUER.name, 198, 16, { align: 'right' });

		doc.setFont('helvetica', 'normal');
		doc.setFontSize(9.5);
		doc.text(INVOICE_ISSUER.addressLine1, 198, 21.5, { align: 'right' });
		doc.text(INVOICE_ISSUER.addressLine2, 198, 26, { align: 'right' });
		let headerY = 30.5;
		if (settings.phone) {
			doc.text(`Tel: ${settings.phone}`, 198, headerY, { align: 'right' });
			headerY += 4.5;
		}
		if (settings.ownerName) {
			doc.text(settings.ownerName, 198, headerY, { align: 'right' });
			headerY += 4.5;
		}
		if (settings.email) doc.text(settings.email, 198, headerY, { align: 'right' });
		return;
	}

	doc.setFont('helvetica', 'bold');
	doc.setFontSize(11);
	doc.text(INVOICE_ISSUER.name, 198, 17, { align: 'right' });
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(9);
	doc.text(
		`Factura Nº: ${invoice.number ?? 'Borrador'} · ${formatDate(invoice.issuedAt)}`,
		198,
		22.5,
		{ align: 'right' }
	);
}

function drawParties(doc: Doc, invoice: Invoice, settings: InvoiceSettings) {
	doc.setLineWidth(0.35);
	doc.roundedRect(12, 50, 118, 24, 1.5, 1.5);
	doc.roundedRect(138, 50, 60, 26, 1.5, 1.5);

	doc.setFontSize(9);
	const clientRows: [string, string][] = [
		['Cliente:', invoice.customerName],
		['CIF/NIF:', invoice.customerTaxId],
		['Dirección:', invoice.customerAddress]
	];
	doc.setFont('helvetica', 'bold');
	for (const [index, [label]] of clientRows.entries()) {
		doc.text(label, 15, 56 + index * 7.5);
	}
	doc.setFont('helvetica', 'normal');
	for (const [index, [, value]] of clientRows.entries()) {
		doc.text(fit(doc, value, 90), 37, 56 + index * 7.5);
	}

	const metaRows: [string, string][] = [
		['Fecha:', formatDate(invoice.issuedAt)],
		['CIF/NIF:', settings.taxId],
		['Factura Nº:', invoice.number ?? 'Borrador']
	];
	doc.setFont('helvetica', 'bold');
	for (const [index, [label]] of metaRows.entries()) {
		doc.text(label, 141, 56 + index * 7.5);
	}
	doc.setFont('helvetica', 'normal');
	for (const [index, [, value]] of metaRows.entries()) {
		doc.text(fit(doc, value, 27), 168, 56 + index * 7.5);
	}

	// Thin separators between client fields, like the on-screen preview.
	doc.setLineWidth(0.2);
	doc.line(12, 59.8, 130, 59.8);
	doc.line(12, 67.3, 130, 67.3);
}

function columnRight(index: number): number {
	return (COLUMN_X[index] ?? 0) + (COLUMN_WIDTHS[index] ?? 0) - 2;
}

function drawTableHeader(doc: Doc, top: number) {
	doc.setFillColor(230, 230, 230);
	doc.rect(MARGIN_X, top, CONTENT_W, HEADER_HEIGHT, 'F');
	doc.setDrawColor(51, 51, 51);
	doc.setLineWidth(0.35);
	doc.rect(MARGIN_X, top, CONTENT_W, HEADER_HEIGHT);

	doc.setFont('helvetica', 'bold');
	doc.setFontSize(8.2);
	doc.setTextColor(17, 17, 17);
	doc.text('Albarán', 14, top + 4.5);
	doc.text('Fecha', 38, top + 4.5);
	doc.text('Descripción', 56, top + 4.5);
	doc.text('Cantidad', columnRight(3), top + 4.5, { align: 'right' });
	doc.text('Precio', columnRight(4), top + 3.4, { align: 'right' });
	doc.text('Unidad', columnRight(4), top + 6.4, { align: 'right' });
	doc.text('Precio', columnRight(5), top + 3.4, { align: 'right' });
	doc.text('Total', columnRight(5), top + 6.4, { align: 'right' });

	doc.setLineWidth(0.25);
	for (let index = 1; index < COLUMN_X.length; index += 1) {
		doc.line(COLUMN_X[index] ?? 0, top, COLUMN_X[index] ?? 0, top + HEADER_HEIGHT);
	}
}

function drawTableFrame(doc: Doc, top: number) {
	doc.setDrawColor(51, 51, 51);
	doc.setLineWidth(0.35);
	doc.rect(MARGIN_X, top, CONTENT_W, TABLE_BOTTOM - top);
	doc.setLineWidth(0.2);
	for (let index = 1; index < COLUMN_X.length; index += 1) {
		doc.line(COLUMN_X[index] ?? 0, top + HEADER_HEIGHT, COLUMN_X[index] ?? 0, TABLE_BOTTOM);
	}
}

function drawRows(doc: Doc, lines: readonly InvoiceLine[], top: number) {
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8.4);
	doc.setTextColor(17, 17, 17);

	for (const [index, line] of lines.entries()) {
		const baseline = top + HEADER_HEIGHT + index * ROW_HEIGHT + 4.4;
		doc.text(fit(doc, line.deliveryNote, COLUMN_WIDTHS[0] - 4), COLUMN_X[0] + 2, baseline);
		doc.text(formatDate(line.lineDate), COLUMN_X[1] + 2, baseline);
		doc.text(fit(doc, line.description, COLUMN_WIDTHS[2] - 4), COLUMN_X[2] + 2, baseline);
		doc.text(String(line.quantity), columnRight(3), baseline, { align: 'right' });
		doc.text(money(line.unitPrice), columnRight(4), baseline, { align: 'right' });
		doc.text(money(computeInvoiceLineTotal(line)), columnRight(5), baseline, { align: 'right' });
	}
}

function drawFooter(
	doc: Doc,
	invoice: Invoice,
	lines: readonly InvoiceLine[],
	settings: InvoiceSettings,
	page: number,
	pages: number
) {
	const totals = computeInvoiceTotals(lines, invoice.shipping, invoice.vatRate);

	// Economic summary.
	const widths = [43, 34, 30, 41, 38];
	const cells = [
		['Suma de Importes', money(totals.linesTotal)],
		['Envío y manipulación', money(totals.shipping)],
		['% del I.V.A.', `${String(invoice.vatRate).replace('.', ',')} %`],
		['Importe del I.V.A.', money(totals.vatAmount)],
		['TOTAL FACTURA', money(totals.total)]
	] as const;

	doc.setDrawColor(51, 51, 51);
	doc.setLineWidth(0.35);
	doc.roundedRect(MARGIN_X, 246, CONTENT_W, 16, 1.5, 1.5);

	let x = MARGIN_X;
	for (const [index, width] of widths.entries()) {
		const cell = cells[index];
		if (!cell) continue;
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(7.4);
		doc.text(fit(doc, cell[0], width - 3), x + width / 2, 250.6, { align: 'center' });
		doc.setFontSize(9.6);
		doc.text(fit(doc, cell[1], width - 3), x + width / 2, 258.2, { align: 'center' });
		x += width;
		if (index < widths.length - 1) {
			doc.setLineWidth(0.2);
			doc.line(x, 246, x, 262);
		}
	}

	// Amount in words.
	doc.roundedRect(MARGIN_X, 264, CONTENT_W, 9, 1.5, 1.5);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(9);
	doc.text('SON:', 14, 269.8);
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8.6);
	const words = `${amountInWords(totals.total)} (${money(totals.total)})`;
	doc.text(fit(doc, words, CONTENT_W - 18), 28, 269.8);

	// Payment methods disappear when nothing is configured.
	if (settings.iban || settings.bizum) {
		doc.roundedRect(MARGIN_X, 275, CONTENT_W, 13.5, 1.5, 1.5);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(8.8);
		doc.text('Formas de pago:', 14, 280.6);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8.4);
		let paymentY = 280.6;
		if (settings.iban) {
			doc.text(fit(doc, `Transferencia a la cuenta: ${settings.iban}`, 122), 42, paymentY);
			paymentY += 4;
		}
		if (settings.bizum) {
			doc.text(fit(doc, `Bizum al: ${settings.bizum}`, 122), 42, paymentY);
		}
		doc.text(`Pág. ${page} de ${pages}`, 196, 285, { align: 'right' });
	} else {
		doc.text(`Pág. ${page} de ${pages}`, 196, 292, { align: 'right' });
	}
}

function drawPageNumber(doc: Doc, page: number, pages: number) {
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8.4);
	doc.setTextColor(17, 17, 17);
	doc.text(`Pág. ${page} de ${pages}`, 196, 288, { align: 'right' });
}

async function fetchLogoDataUrl(): Promise<string | null> {
	try {
		const response = await fetch('/invoice-logo.png');
		if (!response.ok) return null;
		const blob = await response.blob();
		return await new Promise<string | null>((resolve) => {
			const reader = new FileReader();
			reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
			reader.onerror = () => resolve(null);
			reader.readAsDataURL(blob);
		});
	} catch {
		return null;
	}
}

type JsPdfModule = { jsPDF: typeof JsPdf };

let jsPdfModule: Promise<JsPdfModule> | null = null;
let logoPromise: Promise<string | null> | null = null;

function loadJsPdf(): Promise<JsPdfModule> {
	jsPdfModule ??= import('jspdf').catch((error: unknown) => {
		jsPdfModule = null; // offline first load: let the next attempt retry
		throw error;
	});
	return jsPdfModule;
}

function logoDataUrl(): Promise<string | null> {
	logoPromise ??= fetchLogoDataUrl().then((logo) => {
		if (logo === null) logoPromise = null;
		return logo;
	});
	return logoPromise;
}

/**
 * Load jsPDF and the logo ahead of the click. iOS only lets a page share or
 * download a file shortly after the user's tap; with both cached, building
 * the PDF no longer waits on the network and stays inside that window.
 */
export function preloadInvoicePdf(): void {
	void loadJsPdf().catch(() => undefined);
	void logoDataUrl();
}

/** How the PDF reached the user. */
export type PdfDelivery = 'downloaded' | 'shared' | 'cancelled' | 'needs-tap';

function isIos(): boolean {
	const nav = navigator as Navigator & { standalone?: boolean };
	return (
		/iPad|iPhone|iPod/.test(nav.userAgent) ||
		// iPadOS reports itself as a Mac; touch points give it away.
		(nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
	);
}

function isStandalone(): boolean {
	const nav = navigator as Navigator & { standalone?: boolean };
	return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function saveWithLink(blob: Blob, fileName: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.rel = 'noopener';
	link.style.display = 'none';
	document.body.append(link);
	link.click();
	link.remove();
	// Revoking at once cancels the download in Safari and Firefox.
	window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Hand a PDF to the user in the way each platform supports.
 *
 * - iPhone / iPad: the share sheet ("Guardar en Archivos", AirDrop, Mail…).
 *   A blob link there opens a full-screen viewer, and in the home-screen app
 *   it has no way back to the app.
 * - Everything else (Android, Windows, macOS, Linux): a regular download.
 */
export async function deliverPdf(
	blob: Blob,
	fileName: string,
	title: string
): Promise<PdfDelivery> {
	if (isIos()) {
		const file = new File([blob], fileName, { type: 'application/pdf' });
		if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file], title });
				return 'shared';
			} catch (error) {
				const name = error instanceof DOMException ? error.name : '';
				if (name === 'AbortError') return 'cancelled';
				// NotAllowedError: the tap is too old. In the home-screen app a
				// link would trap the user in the viewer, so ask for a new tap.
				if (name === 'NotAllowedError' && isStandalone()) return 'needs-tap';
				if (name !== 'NotAllowedError') throw error;
			}
		}
	}

	saveWithLink(blob, fileName);
	return 'downloaded';
}

/** Build the PDF and hand it to the user (download or share sheet). */
export async function downloadInvoicePdf(
	invoice: Invoice,
	lines: readonly InvoiceLine[],
	settings: InvoiceSettings
): Promise<PdfDelivery> {
	const { jsPDF } = await loadJsPdf();
	const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
	doc.setProperties({
		title: `Factura ${invoice.number ?? 'borrador'}`,
		subject: `Factura de ${invoice.customerName}`,
		author: INVOICE_ISSUER.name,
		creator: 'Tartas Paola Madrid'
	});

	const logo = await logoDataUrl();
	const pages = paginateInvoiceLines(lines);

	for (const [pageIndex, pageLines] of pages.entries()) {
		if (pageIndex > 0) doc.addPage();
		const first = pageIndex === 0;
		const tableTop = first ? TABLE_TOP_FIRST : TABLE_TOP_NEXT;

		if (first) {
			if (logo) doc.addImage(logo, 'PNG', 12, 9, 32, 32);
			drawPageHeader(doc, invoice, settings, true);
			drawParties(doc, invoice, settings);
		} else {
			if (logo) doc.addImage(logo, 'PNG', 12, 8, 18, 18);
			drawPageHeader(doc, invoice, settings, false);
		}

		drawTableFrame(doc, tableTop);
		drawTableHeader(doc, tableTop);
		drawRows(doc, pageLines, tableTop);

		if (pageIndex === pages.length - 1) {
			drawFooter(doc, invoice, lines, settings, pageIndex + 1, pages.length);
		} else {
			drawPageNumber(doc, pageIndex + 1, pages.length);
		}
	}

	const blob = doc.output('blob');
	return deliverPdf(blob, invoiceFileName(invoice), `Factura ${invoice.number ?? 'borrador'}`);
}
