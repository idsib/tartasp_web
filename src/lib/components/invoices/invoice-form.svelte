<script lang="ts">
	import { untrack } from 'svelte';
	import { goto, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/ui/button.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import MoneyInput from '#lib/components/ui/money-input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import InvoicePreview from '#lib/components/invoices/invoice-preview.svelte';
	import {
		issueInvoice,
		loadInvoiceSettings,
		saveInvoice,
		saveInvoiceSettings,
		watchInvoiceOrderSources,
		deleteInvoice,
		watchInvoice,
		watchInvoiceNumbers,
		watchInvoicesOverview,
		type InvoiceOrderSource
	} from '#lib/client/invoices/repository.js';
	import {
		downloadInvoicePdf,
		preloadInvoicePdf,
		type PdfDelivery
	} from '#lib/client/invoices/pdf.js';
	import {
		computeInvoiceLineTotal,
		DEFAULT_INVOICE_VAT_RATE,
		invoiceFileName,
		nextInvoiceNumber,
		type Invoice,
		type InvoiceLine
	} from '#lib/domain/invoices/invoice.js';
	import { centsToInput, formatMoney, parseAmountToCents } from '#lib/core/money.js';
	import { today } from '#lib/core/dates.js';
	import { invoiceInputSchema, type InvoiceInput } from '#lib/schemas/invoices.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { uuid } from '#lib/core/ids.js';

	/**
	 * Invoice editor. Same component for a new invoice and for reopening a
	 * saved one; an issued invoice is read-only and can only be downloaded.
	 *
	 * Live preview is derived from the field state, so there is no "update"
	 * button and the preview can never disagree with what will be saved.
	 */

	let {
		initialInvoice = null,
		initialLines = [],
		canWrite = false
	}: {
		initialInvoice?: Invoice | null;
		initialLines?: InvoiceLine[];
		canWrite?: boolean;
	} = $props();

	type LineDraft = {
		key: string;
		deliveryNote: string;
		lineDate: string;
		description: string;
		quantityText: string | number;
		unitPriceText: string;
	};

	function lineDraft(line?: InvoiceLine): LineDraft {
		return {
			key: line?.id ?? uuid(),
			deliveryNote: line?.deliveryNote ?? '',
			lineDate: line?.lineDate ?? '',
			description: line?.description ?? '',
			quantityText: line ? String(line.quantity) : '1',
			unitPriceText: line ? centsToInput(line.unitPrice) : ''
		};
	}

	// Props only seed the editable copy; later prop changes must not overwrite edits.
	const initial = untrack(() => ({ invoice: initialInvoice, lines: initialLines }));

	let currentId = $state<string | null>(initial.invoice?.id ?? null);
	let savedInvoice = $state<Invoice | null>(initial.invoice);
	let number = $state<string | null>(initial.invoice?.number ?? null);
	let numberText = $state(initial.invoice?.number ?? '');
	let numberEdited = $state(initial.invoice?.number != null);
	let orderId = $state<string | null>(initial.invoice?.orderId ?? null);
	let customerId = $state<string | null>(initial.invoice?.customerId ?? null);
	let customerName = $state(initial.invoice?.customerName ?? '');
	let customerTaxId = $state(initial.invoice?.customerTaxId ?? '');
	let customerAddress = $state(initial.invoice?.customerAddress ?? '');
	let issuedAt = $state(initial.invoice?.issuedAt ?? today());
	let shippingText = $state(centsToInput(initial.invoice?.shipping ?? 0));
	let vatRateText = $state(String(initial.invoice?.vatRate ?? DEFAULT_INVOICE_VAT_RATE));
	let lines = $state<LineDraft[]>(
		initial.lines.length > 0 ? initial.lines.map((line) => lineDraft(line)) : [lineDraft()]
	);
	let settings = $state(loadInvoiceSettings());

	let sources = $state<InvoiceOrderSource[]>([]);
	let invoiceNumbers = $state<(string | null)[]>([]);
	let importOrderId = $state('');

	let saving = $state(false);
	let generating = $state(false);
	let downloading = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let error = $state<string | null>(null);
	let notice = $state<string | null>(null);

	// Set when the live row turns issued without this form issuing it (another
	// device, or a sync): the fields may no longer match the issued document.
	let issuedElsewhere = $state(false);

	// Set when the saved invoice is deleted on another device. The `[id]` page
	// already swaps the form out, but `/invoices/new` keeps it after saving.
	let deletedElsewhere = $state(false);

	const readonly = $derived(
		savedInvoice?.status === 'issued' || issuedElsewhere || deletedElsewhere
	);
	const year = $derived(Number.parseInt(issuedAt.slice(0, 4), 10) || new Date().getFullYear());
	const suggestedNumber = $derived(
		nextInvoiceNumber(invoiceNumbers, Number.isFinite(year) ? year : 0)
	);
	const shownNumber = $derived(numberEdited ? numberText : suggestedNumber);

	const vatRate = $derived(Number.parseFloat(vatRateText.replace(',', '.')) || 0);
	const shipping = $derived(parseAmountToCents(shippingText) ?? 0);

	const previewLines = $derived<InvoiceLine[]>(
		lines.map((line, index) => ({
			id: line.key,
			invoiceId: currentId ?? '',
			deliveryNote: line.deliveryNote,
			lineDate: line.lineDate || null,
			description: line.description,
			quantity: Number(line.quantityText) || 0,
			unitPrice: parseAmountToCents(line.unitPriceText) ?? 0,
			sortOrder: index,
			createdAt: '',
			updatedAt: '',
			deletedAt: null
		}))
	);

	const previewInvoice = $derived({
		number: shownNumber.trim() || suggestedNumber,
		customerName,
		customerTaxId,
		customerAddress,
		issuedAt,
		shipping,
		vatRate
	});

	const linesTotal = $derived(
		previewLines.reduce((sum, line) => sum + computeInvoiceLineTotal(line), 0)
	);

	$effect(() => {
		const invoicesSubscription = watchInvoicesOverview().subscribe({
			next: (rows) => {
				const live = currentId ? rows.find((row) => row.invoice.id === currentId) : undefined;
				if (live?.invoice.status === 'issued' && savedInvoice?.status !== 'issued' && !generating) {
					issuedElsewhere = true;
				}
			},
			error: (reason) => console.error('No se pudo leer la numeración de facturas', reason)
		});
		// Deleted invoices included: their numbers stay taken.
		const numbersSubscription = watchInvoiceNumbers().subscribe({
			next: (numbers) => (invoiceNumbers = numbers),
			error: (reason) => console.error('No se pudo leer la numeración de facturas', reason)
		});
		const sourcesSubscription = watchInvoiceOrderSources().subscribe({
			next: (rows) => (sources = rows),
			error: (reason) => console.error('No se pudieron leer los pedidos de empresa', reason)
		});
		return () => {
			invoicesSubscription.unsubscribe();
			numbersSubscription.unsubscribe();
			sourcesSubscription.unsubscribe();
		};
	});

	$effect(() => {
		const id = currentId;
		if (!id) return;
		const subscription = watchInvoice(id).subscribe({
			next: (result) => {
				if (result.state === 'deleted' && !deleting) deletedElsewhere = true;
			},
			error: (reason) => console.error('No se pudo vigilar la factura', reason)
		});
		return () => subscription.unsubscribe();
	});

	// jsPDF and the logo are fetched before the click, so the PDF is built
	// while the tap still counts (iOS refuses to share/download otherwise).
	$effect(() => {
		preloadInvoicePdf();
	});

	// Issuer and payment details are reused on every invoice, so they are
	// written as soon as they change and are never sent with the document.
	$effect(() => {
		saveInvoiceSettings({ ...settings });
	});

	function addLine() {
		lines = [...lines, lineDraft()];
	}

	function removeLine(key: string) {
		lines = lines.filter((line) => line.key !== key);
	}

	function importOrder() {
		const source = sources.find((item) => item.order.id === importOrderId);
		if (!source) return;
		orderId = source.order.id;
		customerId = source.customer.id;
		customerName = source.customer.name;
		customerTaxId = source.customer.tax_id ?? '';
		customerAddress = source.order.delivery_address ?? source.customer.address ?? '';
		const imported: LineDraft[] = source.lines.map((line) => ({
			key: uuid(),
			deliveryNote: source.order.code,
			lineDate: source.order.delivery_date,
			description: line.description,
			quantityText: String(Math.max(1, line.quantity)),
			// A discounted order line keeps its effective price.
			unitPriceText: centsToInput(
				line.discount_percent > 0 || line.line_total !== line.unit_price * line.quantity
					? Math.round(line.line_total / Math.max(1, line.quantity))
					: line.unit_price
			)
		}));
		lines = imported.length > 0 ? imported : [lineDraft()];
		error = null;
		notice = `Datos y líneas de ${source.order.code} importados. El pedido no se modifica.`;
	}

	/** Validate the form and turn it into the shape the repository stores. */
	function collect(): InvoiceInput | null {
		if (customerName.trim() === '') {
			error = 'Escribe el nombre del cliente.';
			return null;
		}
		const trimmedNumber = shownNumber.trim();
		if (trimmedNumber === '') {
			error = 'Escribe el número de la factura.';
			return null;
		}
		if (trimmedNumber.length > 60) {
			error = 'El número de la factura es demasiado largo.';
			return null;
		}
		if (lines.length === 0) {
			error = 'Añade al menos una línea.';
			return null;
		}
		for (const [index, line] of lines.entries()) {
			if (line.description.trim() === '') {
				error = `Describe la línea ${index + 1}.`;
				return null;
			}
			const quantity = Number(line.quantityText);
			if (!Number.isInteger(quantity) || quantity <= 0) {
				error = `La cantidad de la línea ${index + 1} debe ser un número entero mayor que 0.`;
				return null;
			}
			const unitPrice = parseAmountToCents(line.unitPriceText);
			if (unitPrice === null) {
				error = `El precio de la línea ${index + 1} no es válido.`;
				return null;
			}
			if (parseAmountToCents(shippingText) === null) {
				error = 'El envío no es un importe válido.';
				return null;
			}
			if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) {
				error = 'El IVA debe estar entre 0 y 100.';
				return null;
			}
		}

		const parsed = invoiceInputSchema.safeParse({
			number: trimmedNumber === suggestedNumber ? null : trimmedNumber,
			orderId,
			customerId,
			customerName,
			customerTaxId,
			customerAddress,
			issuedAt,
			shipping,
			vatRate,
			lines: lines.map((line) => ({
				deliveryNote: line.deliveryNote,
				lineDate: line.lineDate,
				description: line.description,
				quantity: Number(line.quantityText),
				unitPrice: parseAmountToCents(line.unitPriceText) ?? 0
			}))
		});
		if (!parsed.success) {
			error = parsed.error.issues[0]?.message ?? 'Revisa los datos de la factura.';
			return null;
		}
		return parsed.data;
	}

	/** Save the form as a draft. Issuing is a separate step (`issueInvoice`). */
	async function persist(): Promise<Invoice | null> {
		if (!canWrite || saving || deleting || readonly) return null;
		error = null;
		notice = null;
		const input = collect();
		if (!input) return null;

		saving = true;
		try {
			const isNew = currentId === null;
			const saved = await saveInvoice(input, { id: currentId });
			currentId = saved.id;
			savedInvoice = saved;
			number = saved.number;
			if (saved.number === null) {
				numberEdited = false;
				numberText = '';
			}
			// A saved draft must survive a reload; the new page has no id.
			if (isNew) replaceState(resolve('/(app)/invoices/[id]', { id: saved.id }), {});
			notice = 'Borrador guardado.';
			void sync.sync();
			return saved;
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'No se pudo guardar la factura.';
			return null;
		} finally {
			saving = false;
		}
	}

	async function generatePdf() {
		if (!canWrite || generating || deleting) return;

		if (readonly) {
			// Only a document issued here matches these fields; one issued
			// elsewhere is downloaded after reloading it.
			if (savedInvoice?.status === 'issued') await download(savedInvoice, previewLines);
			return;
		}

		const saved = await persist();
		if (!saved) return;

		generating = true;
		error = null;
		try {
			const issued = await issueInvoice(saved.id);
			savedInvoice = issued;
			number = issued.number;
			if (issued.number) {
				numberText = issued.number;
				numberEdited = true;
			}
			void sync.sync();
			await download(issued, previewLines, `Factura ${issued.number} emitida. `);
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'No se pudo emitir la factura.';
		} finally {
			generating = false;
		}
	}

	function deliveryNotice(result: PdfDelivery, fileName: string): string {
		switch (result) {
			case 'downloaded':
				return `PDF ${fileName} descargado.`;
			case 'shared':
				return `PDF ${fileName} listo.`;
			case 'cancelled':
				return 'No se ha guardado el PDF. Pulsa DESCARGAR FACTURA cuando quieras.';
			case 'needs-tap':
				return 'Pulsa DESCARGAR FACTURA para guardar el PDF.';
		}
	}

	async function download(invoice: Invoice, invoiceLines: InvoiceLine[], prefix = '') {
		error = null;
		try {
			const result = await downloadInvoicePdf(invoice, invoiceLines, settings);
			notice = prefix + deliveryNotice(result, invoiceFileName(invoice));
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'No se pudo generar el PDF.';
			if (prefix) notice = `${prefix}Pulsa DESCARGAR FACTURA para volver a intentarlo.`;
		}
	}

	const isIssued = $derived(savedInvoice?.status === 'issued' || issuedElsewhere);

	const deleteDescription = $derived(
		isIssued
			? `${number ? `Factura ${number}` : 'Factura'} de ${customerName}. Desaparecerá de la app en todos los dispositivos y su número volverá a estar libre para la siguiente factura. Si ya la enviaste al cliente, tenlo en cuenta.`
			: `Borrador de ${customerName || 'factura sin cliente'}. Desaparecerá de la app en todos los dispositivos.`
	);

	async function confirmDelete() {
		if (!canWrite || !currentId || deleting) return;
		deleting = true;
		deleteError = null;
		try {
			await deleteInvoice(currentId);
			void sync.sync();
			confirmingDelete = false;
			await goto(resolve('invoices'), { replaceState: true });
		} catch (reason) {
			deleteError = reason instanceof Error ? reason.message : 'No se pudo eliminar la factura.';
		} finally {
			deleting = false;
		}
	}

	async function downloadCurrent() {
		if (!savedInvoice || savedInvoice.status !== 'issued' || downloading) return;
		downloading = true;
		try {
			await download(savedInvoice, previewLines);
		} finally {
			downloading = false;
		}
	}
</script>

<div class="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
	<div class="flex flex-col gap-4">
		{#if !canWrite}
			<div
				class="rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
				role="status"
			>
				Tu usuario no tiene permiso para editar facturas. Puedes consultarlas, pero no guardar
				cambios.
			</div>
		{/if}

		{#if deletedElsewhere}
			<div
				class="rounded-xl bg-status-danger/15 px-3.5 py-2.5 text-sm text-status-danger"
				role="status"
			>
				Esta factura se ha eliminado desde otro dispositivo.
				<a href={resolve('invoices')} class="font-semibold underline">Volver a facturas</a>
			</div>
		{:else if issuedElsewhere && savedInvoice?.status !== 'issued'}
			<div
				class="rounded-xl bg-status-warn/15 px-3.5 py-2.5 text-sm text-status-warn ring-1 ring-status-warn/25 ring-inset"
				role="status"
			>
				Esta factura se ha emitido desde otro dispositivo y ya no se puede modificar. Recarga la
				página para ver el documento definitivo.
			</div>
		{:else if readonly}
			<div
				class="rounded-xl bg-status-ok/14 px-3.5 py-2.5 text-sm text-status-ok ring-1 ring-status-ok/25 ring-inset"
				role="status"
			>
				Factura emitida. Es un documento definitivo: se abre en sólo lectura.
			</div>
		{/if}

		{#if notice}
			<div
				class="flex items-center justify-between gap-2 rounded-xl bg-status-ok/14 px-3.5 py-2.5 text-sm text-status-ok ring-1 ring-status-ok/25 ring-inset"
				role="status"
			>
				<p>{notice}</p>
				<button
					type="button"
					class="inline-flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-status-ok/15"
					onclick={() => (notice = null)}
					aria-label="Cerrar aviso"
				>
					<Icon name="close" class="size-3.5" />
				</button>
			</div>
		{/if}

		{#if error}
			<p
				class="rounded-xl bg-status-danger/15 px-3.5 py-2.5 text-sm text-status-danger"
				role="alert"
			>
				{error}
			</p>
		{/if}

		{#if !readonly && canWrite}
			<Card class="p-4">
				<h2 class="mb-2 text-sm font-semibold text-chocolate-900">Empresa</h2>
				<div class="flex flex-col gap-3">
					<Select label="Importar pedido de empresa" bind:value={importOrderId}>
						<option value="">Selecciona un pedido…</option>
						{#each sources as source (source.order.id)}
							<option value={source.order.id}>
								{source.order.code} · {source.customer.name} · {formatMoney(source.order.total)}
							</option>
						{/each}
					</Select>
					<Button
						variant="secondary"
						disabled={!importOrderId || sources.length === 0}
						onclick={importOrder}
					>
						Importar datos y líneas
					</Button>
					{#if sources.length === 0}
						<p class="text-xs text-chocolate-500">
							No hay pedidos de empresa disponibles. También puedes crear una factura manual.
						</p>
					{/if}
				</div>
			</Card>
		{/if}

		<Card class="p-4">
			<h2 class="mb-3 text-sm font-semibold text-chocolate-900">Cliente y factura</h2>
			<div class="flex flex-col gap-3">
				<Input
					label="Cliente"
					name="customerName"
					required
					disabled={readonly}
					bind:value={customerName}
				/>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="CIF/NIF del cliente"
						name="customerTaxId"
						disabled={readonly}
						bind:value={customerTaxId}
					/>
					<Input
						label="Fecha"
						name="issuedAt"
						type="date"
						required
						disabled={readonly}
						bind:value={issuedAt}
					/>
				</div>
				<Input
					label="Dirección"
					name="customerAddress"
					disabled={readonly}
					bind:value={customerAddress}
				/>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<Select label="% IVA" name="vatRate" disabled={readonly} bind:value={vatRateText}>
						<option value="0">0 %</option>
						<option value="4">4 %</option>
						<option value="10">10 %</option>
						<option value="21">21 %</option>
					</Select>
					<MoneyInput
						label="Envío y manipulación"
						name="shipping"
						disabled={readonly}
						bind:value={shippingText}
					/>
					<Input
						label="Número"
						name="invoiceNumber"
						required
						disabled={readonly}
						value={shownNumber}
						oninput={(event) => {
							numberEdited = true;
							numberText = (event.currentTarget as HTMLInputElement).value;
						}}
					/>
				</div>
			</div>
		</Card>

		<Card class="p-4">
			<div class="mb-3 flex items-center justify-between gap-2">
				<h2 class="text-sm font-semibold text-chocolate-900">Líneas</h2>
				{#if !readonly}
					<Button variant="secondary" size="sm" onclick={addLine}>
						<Icon name="plus" class="size-4" />
						Añadir línea
					</Button>
				{/if}
			</div>

			<ul class="flex flex-col gap-3">
				{#each lines as line, index (line.key)}
					<li class="rounded-xl border border-cream-300/80 p-3 dark:border-white/10">
						<div class="mb-2 flex items-center justify-between gap-2">
							<span class="text-xs font-semibold tracking-wide text-chocolate-500 uppercase">
								Línea {index + 1}
							</span>
							{#if !readonly}
								<button
									type="button"
									onclick={() => removeLine(line.key)}
									class="inline-flex size-11 items-center justify-center rounded-lg text-status-danger hover:bg-status-danger/10"
									aria-label="Quitar línea {index + 1}"
								>
									<Icon name="trash" class="size-4" />
								</button>
							{/if}
						</div>
						<div class="flex flex-col gap-2.5">
							<Input
								label="Descripción"
								required
								disabled={readonly}
								bind:value={line.description}
							/>
							<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
								<Input label="Albarán" disabled={readonly} bind:value={line.deliveryNote} />
								<Input label="Fecha" type="date" disabled={readonly} bind:value={line.lineDate} />
								<Input
									label="Cantidad"
									type="number"
									inputmode="numeric"
									disabled={readonly}
									bind:value={line.quantityText}
								/>
								<MoneyInput
									label="Precio unidad"
									disabled={readonly}
									bind:value={line.unitPriceText}
								/>
							</div>
							<p class="text-right text-xs text-chocolate-500">
								Total línea:
								<span class="font-semibold text-chocolate-900 tabular-nums">
									{formatMoney(
										computeInvoiceLineTotal({
											quantity: Number(line.quantityText) || 0,
											unitPrice: parseAmountToCents(line.unitPriceText) ?? 0
										})
									)}
								</span>
							</p>
						</div>
					</li>
				{/each}
			</ul>

			<div
				class="mt-3 flex items-center justify-between border-t border-cream-300/80 pt-3 text-sm dark:border-white/10"
			>
				<span class="text-chocolate-500">Suma de líneas</span>
				<span class="font-semibold text-chocolate-900 tabular-nums">{formatMoney(linesTotal)}</span>
			</div>
		</Card>

		{#if !readonly && canWrite}
			<details class="surface-card p-4">
				<summary
					class="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-chocolate-900"
				>
					Datos del emisor y formas de pago
				</summary>
				<p class="mt-1 text-xs text-chocolate-500">
					Se guardan en este dispositivo y se reutilizan en todas las facturas.
				</p>
				<div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input label="Teléfono" name="issuerPhone" bind:value={settings.phone} />
					<Input label="Titular" name="issuerOwner" bind:value={settings.ownerName} />
					<Input label="Email" name="issuerEmail" type="email" bind:value={settings.email} />
					<Input label="CIF/NIF del emisor" name="issuerTaxId" bind:value={settings.taxId} />
					<Input label="IBAN" name="issuerIban" bind:value={settings.iban} />
				</div>
			</details>
		{/if}

		<div class="flex flex-wrap gap-2">
			{#if !readonly && canWrite}
				<Button
					variant="secondary"
					loading={saving}
					disabled={generating}
					onclick={() => void persist()}
				>
					GUARDAR BORRADOR
				</Button>
				<Button loading={generating} disabled={saving} onclick={() => void generatePdf()}>
					GENERAR PDF
				</Button>
			{/if}
			{#if savedInvoice?.status === 'issued'}
				<Button
					variant="secondary"
					loading={generating || downloading}
					onclick={() => void downloadCurrent()}
				>
					DESCARGAR FACTURA
				</Button>
			{/if}
			{#if canWrite && currentId && !deletedElsewhere}
				<Button
					variant="danger"
					disabled={saving || generating || deleting}
					onclick={() => {
						deleteError = null;
						confirmingDelete = true;
					}}
				>
					{isIssued ? 'ELIMINAR FACTURA' : 'ELIMINAR BORRADOR'}
				</Button>
			{/if}
			<a
				href={resolve('orders')}
				class="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-chocolate-700 hover:bg-chocolate-100 dark:text-chocolate-700 dark:hover:bg-white/8"
			>
				VOLVER A PEDIDOS
			</a>
		</div>
	</div>

	<div class="lg:sticky lg:top-20">
		<InvoicePreview invoice={previewInvoice} lines={previewLines} {settings} />
	</div>
</div>

<ConfirmDialog
	open={confirmingDelete}
	title={isIssued ? '¿Eliminar esta factura emitida?' : '¿Eliminar este borrador?'}
	description={deleteDescription}
	confirmLabel="Sí, eliminar"
	busy={deleting}
	error={deleteError}
	onconfirm={() => void confirmDelete()}
	oncancel={() => {
		if (deleting) return;
		confirmingDelete = false;
		deleteError = null;
	}}
/>
