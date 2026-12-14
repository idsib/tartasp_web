<script lang="ts">
	import {
		amountInWords,
		computeInvoiceLineTotal,
		computeInvoiceTotals,
		INVOICE_ISSUER,
		paginateInvoiceLines,
		type Invoice,
		type InvoiceLine,
		type InvoiceSettings
	} from '#lib/domain/invoices/invoice.js';
	import { formatMoney } from '#lib/core/money.js';

	/**
	 * A4 preview of the invoice, built with container units so it scales to the
	 * available width while keeping the proportions of the printed document.
	 * The PDF generator mirrors this layout page by page.
	 */

	let {
		invoice,
		lines,
		settings
	}: {
		invoice: Pick<
			Invoice,
			| 'number'
			| 'customerName'
			| 'customerTaxId'
			| 'customerAddress'
			| 'issuedAt'
			| 'shipping'
			| 'vatRate'
		>;
		lines: readonly InvoiceLine[];
		settings: InvoiceSettings;
	} = $props();

	const totals = $derived(computeInvoiceTotals(lines, invoice.shipping, invoice.vatRate));
	const pages = $derived(paginateInvoiceLines(lines));

	function formatDate(iso: string | null | undefined): string {
		if (!iso) return '';
		const [year, month, day] = iso.split('-');
		return `${day}/${month}/${year}`;
	}
</script>

<div class="invoice-pages">
	{#each pages as page, pageIndex (pageIndex)}
		<div class="sheet" class:continuation={pageIndex > 0}>
			{#if pageIndex === 0}
				<header class="head">
					<img src="/invoice-logo.png" alt="Tartas Paola" class="logo" />
					<div class="issuer">
						<p class="issuer-name">{INVOICE_ISSUER.name}</p>
						<p>{INVOICE_ISSUER.addressLine1}</p>
						<p>{INVOICE_ISSUER.addressLine2}</p>
						{#if settings.phone}<p>Tel: {settings.phone}</p>{/if}
						{#if settings.ownerName}<p>{settings.ownerName}</p>{/if}
						{#if settings.email}<p>{settings.email}</p>{/if}
					</div>
				</header>

				<div class="parties">
					<div class="box client">
						<div class="field">
							<span class="label">Cliente:</span><span class="value">{invoice.customerName}</span>
						</div>
						<div class="field">
							<span class="label">CIF/NIF:</span><span class="value">{invoice.customerTaxId}</span>
						</div>
						<div class="field">
							<span class="label">Dirección:</span><span class="value"
								>{invoice.customerAddress}</span
							>
						</div>
					</div>
					<div class="box meta">
						<div class="field">
							<span class="label">Fecha:</span><span class="value"
								>{formatDate(invoice.issuedAt)}</span
							>
						</div>
						<div class="field">
							<span class="label">CIF/NIF:</span><span class="value">{settings.taxId}</span>
						</div>
						<div class="field">
							<span class="label">Factura Nº:</span><span class="value"
								>{invoice.number ?? 'Borrador'}</span
							>
						</div>
					</div>
				</div>
			{:else}
				<div class="continuation-head">
					<span class="issuer-name">{INVOICE_ISSUER.name}</span>
					<span>Factura Nº: {invoice.number ?? 'Borrador'}</span>
				</div>
			{/if}

			<div class="table-block">
				<table>
					<colgroup>
						<col style="width: 13%" />
						<col style="width: 10%" />
						<col style="width: 40%" />
						<col style="width: 10%" />
						<col style="width: 14%" />
						<col style="width: 13%" />
					</colgroup>
					<thead>
						<tr>
							<th>Albarán</th>
							<th>Fecha</th>
							<th>Descripción</th>
							<th class="num">Cantidad</th>
							<th class="num">Precio Unidad</th>
							<th class="num">Precio Total</th>
						</tr>
					</thead>
					<tbody>
						{#each page as line (line.id)}
							<tr>
								<td>{line.deliveryNote}</td>
								<td>{formatDate(line.lineDate)}</td>
								<td class="description">{line.description}</td>
								<td class="num">{line.quantity}</td>
								<td class="num">{formatMoney(line.unitPrice)}</td>
								<td class="num">{formatMoney(computeInvoiceLineTotal(line))}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			{#if pageIndex === pages.length - 1}
				<div class="totals">
					<div>
						<p class="totals-head">Suma de Importes</p>
						<p class="totals-value">{formatMoney(totals.linesTotal)}</p>
					</div>
					<div>
						<p class="totals-head">Envío y manipulación</p>
						<p class="totals-value">{formatMoney(totals.shipping)}</p>
					</div>
					<div>
						<p class="totals-head">% del I.V.A.</p>
						<p class="totals-value">{invoice.vatRate} %</p>
					</div>
					<div>
						<p class="totals-head">Importe del I.V.A.</p>
						<p class="totals-value">{formatMoney(totals.vatAmount)}</p>
					</div>
					<div>
						<p class="totals-head">TOTAL FACTURA</p>
						<p class="totals-value">{formatMoney(totals.total)}</p>
					</div>
				</div>

				<div class="son">
					<span class="label">SON:</span>
					<span>{amountInWords(totals.total)} ({formatMoney(totals.total)})</span>
				</div>

				{#if settings.iban || settings.bizum}
					<div class="payment">
						<span class="label">Formas de pago:</span>
						<div class="payment-lines">
							{#if settings.iban}
								<p>Transferencia a la cuenta: {settings.iban}</p>
							{/if}
							{#if settings.bizum}
								<p>Bizum al: {settings.bizum}</p>
							{/if}
						</div>
						<span class="page-number">Pág. {pageIndex + 1} de {pages.length}</span>
					</div>
				{:else}
					<p class="page-number alone">Pág. {pageIndex + 1} de {pages.length}</p>
				{/if}
			{:else}
				<p class="page-number alone">Pág. {pageIndex + 1} de {pages.length}</p>
			{/if}
		</div>
	{/each}
</div>

<style>
	.invoice-pages {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.sheet {
		display: flex;
		flex-direction: column;
		width: 100%;
		aspect-ratio: 210 / 297;
		overflow: hidden;
		background: #fff;
		color: #111;
		font-family: Arial, Helvetica, sans-serif;
		font-size: 1.6cqw;
		line-height: 1.28;
		padding: 4.4cqw 5.7cqw 3.4cqw;
		box-shadow: 0 12px 32px rgb(0 0 0 / 18%);
	}

	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 4cqw;
	}

	.logo {
		width: 15.2cqw;
		height: 15.2cqw;
		object-fit: contain;
	}

	.issuer {
		text-align: right;
		font-size: 1.55cqw;
		line-height: 1.35;
	}

	.issuer-name {
		font-size: 2.4cqw;
		font-weight: bold;
		letter-spacing: 0.02em;
	}

	.parties {
		display: grid;
		grid-template-columns: 56cqw 28.6cqw;
		justify-content: space-between;
		margin-top: 2.2cqw;
	}

	.box {
		border: 0.12cqw solid #333;
		border-radius: 1.3cqw;
		padding: 0.7cqw 1.3cqw;
	}

	.field {
		display: grid;
		grid-template-columns: 8.6cqw 1fr;
		align-items: baseline;
		gap: 0.6cqw;
		padding: 0.35cqw 0;
		border-bottom: 0.1cqw solid #777;
		min-height: 2.4cqw;
	}

	.client .field:last-child {
		border-bottom: none;
	}

	.meta .field {
		border-bottom: none;
		grid-template-columns: 9.4cqw 1fr;
	}

	.label {
		font-weight: bold;
		white-space: nowrap;
	}

	.value {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.continuation-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		font-size: 1.5cqw;
		padding-bottom: 1.2cqw;
	}

	.table-block {
		flex: 1 1 auto;
		min-height: 0;
		margin-top: 2.2cqw;
		border: 0.12cqw solid #333;
		border-radius: 1.3cqw;
		overflow: hidden;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	thead th {
		background: #e6e6e6;
		border-bottom: 0.12cqw solid #333;
		padding: 0.85cqw 0.8cqw;
		font-size: 1.42cqw;
		font-weight: bold;
		text-align: left;
	}

	tbody td {
		padding: 0.75cqw 0.8cqw;
		font-size: 1.4cqw;
		vertical-align: top;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	th + th,
	td + td {
		border-left: 0.1cqw solid #333;
	}

	.num {
		text-align: right;
	}

	.description {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.totals {
		display: grid;
		grid-template-columns: 23.5% 18.5% 16% 21.5% 20.5%;
		margin-top: 1.2cqw;
		border: 0.12cqw solid #333;
		border-radius: 1.1cqw;
		overflow: hidden;
		text-align: center;
	}

	.totals > div {
		padding: 0.7cqw 0.5cqw;
	}

	.totals > div + div {
		border-left: 0.1cqw solid #333;
	}

	.totals-head {
		font-size: 1.32cqw;
		font-weight: bold;
	}

	.totals-value {
		margin-top: 0.45cqw;
		font-size: 1.55cqw;
		font-weight: bold;
	}

	.son,
	.payment {
		display: flex;
		align-items: baseline;
		gap: 1.2cqw;
		margin-top: 1cqw;
		padding: 0.6cqw 1.3cqw;
		border: 0.12cqw solid #333;
		border-radius: 1.1cqw;
		font-size: 1.45cqw;
	}

	.payment {
		align-items: flex-start;
		gap: 2cqw;
	}

	.payment-lines {
		flex: 1 1 auto;
	}

	.page-number {
		margin-left: auto;
		white-space: nowrap;
		font-size: 1.35cqw;
	}

	.page-number.alone {
		margin-top: auto;
		text-align: right;
		padding-top: 0.8cqw;
	}
</style>
