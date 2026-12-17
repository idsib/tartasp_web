<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import MoneyInput from '#lib/components/ui/money-input.svelte';
	import {
		watchOrderFormData,
		type CustomerRow,
		type ProductRow
	} from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney, parseAmountToCents, centsToInput } from '#lib/core/money.js';
	import { today } from '#lib/core/dates.js';
	import {
		computeLineTotal,
		computeOrderTotals,
		type OrderChannel,
		type PaymentMethod
	} from '#lib/domain/orders/order.js';
	import { CHANNEL_LABEL, PAYMENT_METHOD_LABEL } from '#lib/components/orders/labels.js';

	/**
	 * Order form, shared by "new order" and "edit order".
	 *
	 * The parent renders it only once the initial values are available, so the
	 * `$state` initialisers below run exactly once with real data.
	 */

	type DraftLine = {
		/** Catalog product already linked to this line, when known. */
		productId?: string;
		description: string;
		quantity: string;
		unitPrice: string;
		discountPercent: string;
		notes: string;
	};
	// Values are kept as `string` because that is what a <select> binds to;
	// they are narrowed back to the domain unions when the payload is built.
	type DraftPayment = { amount: string; method: string; reference: string };

	type OrderPayload = {
		customerId: string | null;
		customerName?: string;
		customerPhone?: string;
		customerEmail?: string;
		channel: OrderChannel;
		deliveryDate: string;
		deliverySlot?: string;
		deliveryAddress?: string;
		notes?: string;
		lines: {
			productId?: string;
			description: string;
			quantity: number;
			unitPrice: number;
			discountPercent: number;
			notes?: string;
		}[];
		payments?: { amount: number; method: PaymentMethod; reference?: string }[];
	};

	type Initial = {
		customerId: string;
		customerName?: string;
		channel: OrderChannel;
		deliveryDate: string;
		deliverySlot: string;
		deliveryAddress: string;
		notes: string;
		lines: DraftLine[];
	};

	let {
		mode = 'create',
		action = '?/create',
		submitLabel = 'Registrar pedido',
		/** Order to return to on cancel; without it the form returns to the list. */
		cancelOrderId,
		initial,
		formError = null
	}: {
		mode?: 'create' | 'edit';
		action?: string;
		submitLabel?: string;
		cancelOrderId?: string;
		initial?: Initial;
		formError?: string | null;
	} = $props();

	const CHANNELS = Object.entries(CHANNEL_LABEL) as [OrderChannel, string][];
	const PAYMENT_METHODS = Object.entries(PAYMENT_METHOD_LABEL) as [PaymentMethod, string][];
	const isCreate = untrack(() => mode === 'create');
	// One-time snapshot: the parent mounts this component only when the values
	// are ready, and later edits belong to the user, not to the incoming props.
	const start = untrack(() => initial);

	let customers = $state<CustomerRow[]>([]);
	let products = $state<ProductRow[]>([]);

	let customerMode = $state<'new' | 'existing'>(start ? 'existing' : 'new');
	let customerId = $state(start?.customerId ?? '');
	let customerName = $state('');
	let customerPhone = $state('');
	let customerEmail = $state('');

	let channel = $state<string>(start?.channel ?? 'phone');
	let deliveryDate = $state(start?.deliveryDate ?? today());
	let deliverySlot = $state(start?.deliverySlot ?? '');
	let deliveryAddress = $state(start?.deliveryAddress ?? '');
	let notes = $state(start?.notes ?? '');

	let lines = $state<DraftLine[]>(
		start && start.lines.length > 0 ? start.lines.map((line) => ({ ...line })) : [emptyLine()]
	);
	let payments = $state<DraftPayment[]>([]);

	let clientError = $state<string | null>(null);
	let submitting = $state(false);

	function emptyLine(): DraftLine {
		return { description: '', quantity: '1', unitPrice: '', discountPercent: '0', notes: '' };
	}

	function emptyPayment(amount = ''): DraftPayment {
		return { amount, method: 'cash', reference: '' };
	}

	/**
	 * A new payment starts at whatever is still owed, so registering a full
	 * payment is one click. The amount stays editable for deposits/partials.
	 */
	function addPayment() {
		payments.push(emptyPayment(totals.pending > 0 ? centsToInput(totals.pending) : ''));
	}

	/**
	 * Keep the line linked to the catalog product whose name was typed. The
	 * price stays editable (offers, custom cakes) and only fills an empty field,
	 * so it never overwrites a deliberate amount.
	 */
	function prefillPrice(line: DraftLine, typed: string) {
		const name = typed.trim().toLowerCase();
		const product =
			name === '' ? undefined : products.find((candidate) => candidate.name.toLowerCase() === name);
		// Changing the text unlinks the old product; otherwise the server would
		// keep the old id and ignore the new name.
		line.productId = product?.id;
		if (product && line.unitPrice.trim() === '') line.unitPrice = centsToInput(product.price);
	}

	$effect(() => {
		const subscription = watchOrderFormData().subscribe({
			next: ({ customers: loadedCustomers, products: loadedProducts }) => {
				customers = loadedCustomers;
				products = loadedProducts;
			},
			error: (error) => console.error('No se pudo leer el catálogo', error)
		});
		void sync.sync();
		return () => subscription.unsubscribe();
	});

	/** Preview only: the authoritative totals are computed by PostgreSQL triggers. */
	const totals = $derived.by(() => {
		const lineTotals = lines.map((line) =>
			computeLineTotal({
				unitPrice: parseAmountToCents(line.unitPrice) ?? 0,
				quantity: Number.parseInt(line.quantity, 10) || 0,
				discountPercent: Number.parseInt(line.discountPercent || '0', 10) || 0
			})
		);
		const orderTotals = computeOrderTotals(lineTotals.map((lineTotal) => ({ lineTotal })));
		const paid = payments.reduce(
			(sum, payment) => sum + (parseAmountToCents(payment.amount) ?? 0),
			0
		);
		return { ...orderTotals, paid, pending: orderTotals.total - paid };
	});

	function buildPayload(): OrderPayload {
		const cleanLines = lines
			.map((line) => ({
				productId: line.productId,
				description: line.description.trim(),
				quantity: Number.parseInt(line.quantity, 10),
				unitPrice: parseAmountToCents(line.unitPrice) ?? 0,
				discountPercent: Number.parseInt(line.discountPercent || '0', 10) || 0,
				notes: line.notes.trim() || undefined
			}))
			.filter((line) => line.description !== '');

		const base: OrderPayload = {
			customerId: customerMode === 'existing' ? customerId || null : null,
			customerName: customerMode === 'new' ? customerName.trim() : undefined,
			customerPhone: customerMode === 'new' ? customerPhone.trim() : undefined,
			customerEmail: customerMode === 'new' ? customerEmail.trim() : undefined,
			channel: channel as OrderChannel,
			deliveryDate,
			deliverySlot: deliverySlot.trim() || undefined,
			deliveryAddress: deliveryAddress.trim() || undefined,
			notes: notes.trim() || undefined,
			lines: cleanLines
		};

		if (!isCreate) return base;

		const cleanPayments = payments
			.map((payment) => ({
				amount: parseAmountToCents(payment.amount) ?? 0,
				method: payment.method as PaymentMethod,
				reference: payment.reference.trim() || undefined
			}))
			.filter((payment) => payment.amount > 0);

		return { ...base, payments: cleanPayments };
	}

	function validate(payload: OrderPayload): string | null {
		if (customerMode === 'existing' && !payload.customerId) return 'Elige un cliente.';
		if (customerMode === 'new' && !payload.customerName) return 'Escribe el nombre del cliente.';
		if (!payload.deliveryDate) return 'Indica la fecha de entrega.';
		if (payload.lines.length === 0) return 'Añade al menos una línea al pedido.';
		for (const line of payload.lines) {
			if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
				return 'Revisa las cantidades: deben ser números enteros mayores que 0.';
			}
			if (line.unitPrice <= 0) return `Indica el precio de "${line.description}".`;
			if (line.discountPercent < 0 || line.discountPercent > 100) {
				return 'El descuento debe estar entre 0 y 100.';
			}
		}
		if (isCreate) {
			for (const payment of payload.payments ?? []) {
				if (payment.amount <= 0) return 'Revisa los importes de los cobros.';
			}
		}
		return null;
	}
</script>

<form
	method="POST"
	{action}
	use:enhance={({ cancel, formData }) => {
		const payload = buildPayload();
		clientError = validate(payload);
		if (clientError) {
			cancel();
			return;
		}
		// The hidden field is the no-JS fallback; with JS we send the freshly
		// built payload so a fast keystroke can never submit a stale one.
		formData.set('payload', JSON.stringify(payload));
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'redirect') await sync.sync();
			await update();
		};
	}}
	class="flex flex-col gap-4"
>
	<input type="hidden" name="payload" value={JSON.stringify(buildPayload())} />

	{#if !sync.online}
		<p class="rounded-lg bg-status-warn/15 px-3 py-2 text-sm text-status-warn" role="status">
			Sin conexión. {isCreate
				? 'Para registrar un pedido nuevo hace falta conexión: el código y los totales los asigna el servidor.'
				: 'Para modificar un pedido hace falta conexión: los totales los recalcula el servidor.'}
			Los cobros y los cambios de estado de pedidos ya creados sí se guardan sin conexión.
		</p>
	{/if}

	{#if formError}
		<p class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger" role="alert">
			{formError}
		</p>
	{/if}
	{#if clientError}
		<p class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger" role="alert">
			{clientError}
		</p>
	{/if}

	<!-- Cliente ------------------------------------------------------------ -->
	<Card class="p-4">
		<h2 class="mb-3 text-sm font-semibold text-chocolate-900">Cliente</h2>

		{#if isCreate && customers.length > 0}
			<div
				class="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-cream-100 p-1 ring-1 ring-cream-300/70 dark:bg-cream-200/70 dark:ring-white/8"
				role="group"
				aria-label="Tipo de cliente"
			>
				<button
					type="button"
					aria-pressed={customerMode === 'new'}
					class="h-10 rounded-lg text-sm font-medium transition-all duration-[--duration-fast] {customerMode ===
					'new'
						? 'bg-brand-600 text-white shadow-sm dark:bg-brand-500 dark:text-white'
						: 'text-chocolate-700 hover:bg-white/70 dark:hover:bg-white/8'}"
					onclick={() => (customerMode = 'new')}
				>
					Nuevo cliente
				</button>
				<button
					type="button"
					aria-pressed={customerMode === 'existing'}
					class="h-10 rounded-lg text-sm font-medium transition-all duration-[--duration-fast] {customerMode ===
					'existing'
						? 'bg-brand-600 text-white shadow-sm dark:bg-brand-500 dark:text-white'
						: 'text-chocolate-700 hover:bg-white/70 dark:hover:bg-white/8'}"
					onclick={() => (customerMode = 'existing')}
				>
					Cliente existente
				</button>
			</div>
		{/if}

		{#if customerMode === 'existing'}
			<Select label="Cliente" bind:value={customerId} required>
				<option value="">Elige un cliente…</option>
				{#if initial?.customerId && !customers.some((c) => c.id === initial?.customerId)}
					<option value={initial.customerId}>{initial.customerName ?? 'Cliente actual'}</option>
				{/if}
				{#each customers as customer (customer.id)}
					<option value={customer.id}>
						{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}
					</option>
				{/each}
			</Select>
		{:else}
			<div class="flex flex-col gap-3">
				<Input label="Nombre" bind:value={customerName} required placeholder="María García" />
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input label="Teléfono" type="tel" bind:value={customerPhone} placeholder="600 000 000" />
					<Input
						label="Email"
						type="email"
						bind:value={customerEmail}
						placeholder="maria@email.com"
					/>
				</div>
			</div>
		{/if}
	</Card>

	<!-- Entrega ------------------------------------------------------------ -->
	<Card class="p-4">
		<h2 class="mb-3 text-sm font-semibold text-chocolate-900">Entrega</h2>
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<Input label="Fecha de entrega" type="date" bind:value={deliveryDate} required />
			<Input
				label="Franja horaria"
				bind:value={deliverySlot}
				placeholder="10:00-12:00"
				hint="Opcional"
			/>
			<div class="sm:col-span-2">
				<Select label="Canal" bind:value={channel}>
					{#each CHANNELS as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</Select>
			</div>
			<div class="sm:col-span-2">
				<Input
					label="Dirección de entrega"
					bind:value={deliveryAddress}
					placeholder="Calle, número, ciudad"
					hint="Opcional: si se deja vacía, se entrega en tienda"
				/>
			</div>
			<div class="sm:col-span-2">
				<Input label="Notas" bind:value={notes} placeholder="Sin gluten, sin nata, dedicatoria…" />
			</div>
		</div>
	</Card>

	<!-- Pedido ------------------------------------------------------------- -->
	<Card class="p-4">
		<div class="mb-3 flex items-center justify-between">
			<h2 class="text-sm font-semibold text-chocolate-900">Pedido</h2>
			<button
				type="button"
				class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-brand-600 hover:bg-brand-500/10 hover:text-brand-700"
				onclick={() => lines.push(emptyLine())}
			>
				+ Añadir línea
			</button>
		</div>

		<datalist id="product-options">
			{#each products as product (product.id)}
				<option value={product.name}></option>
			{/each}
		</datalist>

		<div class="flex flex-col gap-3">
			{#each lines as line, index (index)}
				<div
					class="rounded-xl border border-cream-300/80 bg-cream-50/70 p-3 dark:border-white/8 dark:bg-cream-200/45"
				>
					<div class="mb-2 flex items-center justify-between">
						<p class="text-xs font-medium text-chocolate-500">Línea {index + 1}</p>
						{#if lines.length > 1}
							<button
								type="button"
								class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-status-danger"
								onclick={() => lines.splice(index, 1)}
							>
								Quitar
							</button>
						{/if}
					</div>

					<div class="flex flex-col gap-3">
						<Input
							label="Producto"
							bind:value={line.description}
							list="product-options"
							placeholder="Tarta de chocolate"
							oninput={(event) =>
								prefillPrice(line, (event.currentTarget as HTMLInputElement).value)}
							required
						/>
						<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
							<Input label="Cantidad" inputmode="numeric" bind:value={line.quantity} />
							<MoneyInput label="Precio ud." bind:value={line.unitPrice} />
							<div class="col-span-2 sm:col-span-1">
								<Input label="Dto. %" inputmode="numeric" bind:value={line.discountPercent} />
							</div>
						</div>
						<Input label="Notas" bind:value={line.notes} placeholder="Dedicatoria, alergias…" />
					</div>
				</div>
			{/each}
		</div>

		<p class="mt-3 text-xs text-chocolate-500">
			El nombre que escribas se guarda en el pedido. No se añade nada al catálogo.
		</p>
	</Card>

	<!-- Cobros (solo al crear) --------------------------------------------- -->
	{#if isCreate}
		<Card class="p-4">
			<div class="mb-3 flex items-center justify-between">
				<h2 class="text-sm font-semibold text-chocolate-900">Cobros</h2>
				<button
					type="button"
					class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-brand-600 hover:bg-brand-500/10 hover:text-brand-700"
					onclick={addPayment}
				>
					{totals.pending > 0 ? `+ Cobrar ${formatMoney(totals.pending)}` : '+ Añadir cobro'}
				</button>
			</div>

			{#if payments.length === 0}
				<p class="text-xs text-chocolate-500">
					Sin cobros por ahora. Puedes registrar la señal o el pago completo.
				</p>
			{/if}

			<div class="flex flex-col gap-3">
				{#each payments as payment, index (index)}
					<div
						class="rounded-xl border border-cream-300/80 bg-cream-50/70 p-3 dark:border-white/8 dark:bg-cream-200/45"
					>
						<div class="mb-2 flex items-center justify-between">
							<p class="text-xs font-medium text-chocolate-500">Cobro {index + 1}</p>
							<button
								type="button"
								class="text-xs font-medium text-status-danger"
								onclick={() => payments.splice(index, 1)}
							>
								Quitar
							</button>
						</div>
						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<MoneyInput label="Importe" bind:value={payment.amount} />
							<Select label="Método" bind:value={payment.method}>
								{#each PAYMENT_METHODS as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</Select>
							<div class="sm:col-span-2">
								<Input
									label="Referencia"
									bind:value={payment.reference}
									placeholder="Nº de transferencia, ticket…"
									hint="Opcional"
								/>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</Card>
	{/if}

	<!-- Totales ------------------------------------------------------------ -->
	<Card class="p-4">
		<h2 class="mb-3 text-sm font-semibold text-chocolate-900">Totales</h2>
		<dl class="flex flex-col gap-1.5 text-sm">
			<div class="flex flex-wrap justify-between gap-x-3">
				<dt class="text-chocolate-500">Subtotal</dt>
				<dd class="text-chocolate-900 tabular-nums">{formatMoney(totals.subtotal)}</dd>
			</div>
			<div
				class="flex flex-wrap justify-between gap-x-3 border-t border-cream-300 pt-1.5 font-semibold"
			>
				<dt class="text-chocolate-900">Total</dt>
				<dd class="text-chocolate-900 tabular-nums">{formatMoney(totals.total)}</dd>
			</div>
			{#if isCreate}
				<div class="flex flex-wrap justify-between gap-x-3">
					<dt class="text-chocolate-500">Cobrado</dt>
					<dd class="text-status-ok tabular-nums">{formatMoney(totals.paid)}</dd>
				</div>
				<div class="flex flex-wrap justify-between gap-x-3">
					<dt class="text-chocolate-500">Pendiente</dt>
					<dd class="tabular-nums {totals.pending > 0 ? 'text-status-warn' : 'text-chocolate-900'}">
						{formatMoney(totals.pending)}
					</dd>
				</div>
			{/if}
		</dl>
		<p class="mt-3 text-xs text-chocolate-400">
			Vista previa: el importe definitivo lo calcula la base de datos al guardar.
		</p>
	</Card>

	<div class="flex flex-col gap-2">
		<Button type="submit" fullWidth size="lg" loading={submitting} disabled={!sync.online}>
			{submitLabel}
		</Button>
		{#if cancelOrderId}
			<a
				href={resolve('/(app)/orders/[id]', { id: cancelOrderId })}
				class="inline-flex h-11 items-center justify-center rounded-lg text-sm font-medium text-chocolate-600 hover:bg-chocolate-100"
			>
				Cancelar
			</a>
		{:else}
			<a
				href={resolve('orders')}
				class="inline-flex h-11 items-center justify-center rounded-lg text-sm font-medium text-chocolate-600 hover:bg-chocolate-100"
			>
				Cancelar
			</a>
		{/if}
	</div>
</form>
