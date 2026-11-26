<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import MoneyInput from '#lib/components/ui/money-input.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import OrderStatus from '#lib/components/orders/order-status.svelte';
	import {
		ORDER_STATUS_ACTION,
		CHANNEL_LABEL,
		PAYMENT_METHOD_LABEL
	} from '#lib/components/orders/labels.js';
	import {
		watchOrderDetail,
		recordPayment,
		changeOrderStatus,
		type OrderDetailResult
	} from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney, parseAmountToCents, centsToInput } from '#lib/core/money.js';
	import { formatDateLabel, formatTimestamp, relativeDayLabel } from '#lib/core/dates.js';
	import {
		nextStatuses,
		type OrderStatus as OrderStatusValue,
		type PaymentMethod
	} from '#lib/domain/orders/order.js';
	import type { PageProps } from './$types';

	/**
	 * Order detail.
	 *
	 * Everything is read from Dexie. The two mutations offered here (advance the
	 * status, record a payment) are queued in the outbox and reach Supabase on
	 * their own, so the screen works with no signal.
	 */

	let { data, form }: PageProps = $props();

	const orderId = $derived(page.params.id ?? '');

	let result = $state<OrderDetailResult | null>(null);
	let loaded = $state(false);
	const detail = $derived(result?.state === 'ok' ? result.detail : null);

	/** Deleting is a permissioned operation; the server checks it too. */
	const canDelete = $derived(data.user.permissions.includes('orders.cancel'));

	let amount = $state('');
	let method = $state('cash');
	let reference = $state('');
	let paymentError = $state<string | null>(null);
	let savingPayment = $state(false);
	let statusBusy = $state(false);
	let statusError = $state<string | null>(null);
	let confirmingCancel = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);

	const PAYMENT_METHODS = Object.entries(PAYMENT_METHOD_LABEL) as [PaymentMethod, string][];

	$effect(() => {
		const id = orderId;
		if (!id) return;

		const subscription = watchOrderDetail(id).subscribe({
			next: (value) => {
				result = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer el pedido', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	/** Locally recorded payments are authoritative for the cash figure. */
	const paidTotal = $derived.by(() => {
		if (!detail) return 0;
		if (detail.payments.length === 0) return detail.order.paid_total;
		return detail.payments.reduce((sum, payment) => sum + payment.amount, 0);
	});

	const pending = $derived(detail ? detail.order.total - paidTotal : 0);
	const amountCents = $derived(parseAmountToCents(amount));
	const canSubmitPayment = $derived(amountCents !== null && amountCents > 0 && pending > 0);

	/**
	 * Default the amount to what is still owed.
	 *
	 * The effect only reads `pending`, never `amount`, so typing a partial
	 * payment is not overwritten. When a payment lands (or the order total
	 * changes) the default follows the new pending figure.
	 */
	$effect(() => {
		if (pending > 0) amount = centsToInput(pending);
	});

	async function addPayment(event: SubmitEvent) {
		event.preventDefault();
		if (!detail) return;

		const cents = parseAmountToCents(amount);
		if (cents === null || cents <= 0) {
			paymentError = 'Escribe un importe mayor que 0.';
			return;
		}
		if (cents > pending && pending > 0) {
			paymentError = `El importe supera lo pendiente (${formatMoney(pending)}).`;
			return;
		}

		paymentError = null;
		savingPayment = true;
		try {
			await recordPayment({
				orderId: detail.order.id,
				amount: cents,
				method: method as PaymentMethod,
				reference,
				recordedBy: data.user.id
			});
			amount = '';
			reference = '';
			void sync.sync();
		} catch (error) {
			paymentError = error instanceof Error ? error.message : 'No se pudo registrar el cobro.';
		} finally {
			savingPayment = false;
		}
	}

	async function applyStatus(status: OrderStatusValue) {
		if (!detail) return;
		statusBusy = true;
		statusError = null;
		try {
			await changeOrderStatus(detail.order, status);
			void sync.sync();
		} catch (error) {
			statusError =
				error instanceof Error ? error.message : 'No se pudo cambiar el estado del pedido.';
		} finally {
			statusBusy = false;
		}
	}

	function advance(status: OrderStatusValue) {
		// Cancelling is irreversible: ask in-page instead of window.confirm.
		if (status === 'cancelled') {
			confirmingCancel = true;
			return;
		}
		void applyStatus(status);
	}
</script>

<svelte:head>
	<title>{detail ? `${detail.order.code} · Pedidos` : 'Pedido'} · Tartas Paola</title>
</svelte:head>

<TopBar title={detail ? detail.order.code : 'Pedido'} />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	{#if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando pedido…</p>
	{:else if result?.state === 'deleted'}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">Este pedido está eliminado.</p>
			<a
				href={resolve('orders')}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver a pedidos
			</a>
		</div>
	{:else if !detail}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">
				Este pedido todavía no está en este dispositivo.
			</p>
			<p class="mt-1 text-xs text-chocolate-500">
				Si acabas de crearlo, espera a que termine la sincronización.
			</p>
			<a
				href={resolve('orders')}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver a pedidos
			</a>
		</div>
	{:else}
		{@const order = detail.order}
		{@const customer = detail.customer}

		<div class="mb-4 flex items-center justify-between gap-2">
			<a
				href={resolve('orders')}
				class="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
			>
				<Icon name="arrow-left" class="size-4" />
				<span>Pedidos</span>
			</a>
			<div class="flex items-center gap-2">
				{#if order.status !== 'cancelled'}
					<a
						href={resolve('/(app)/orders/[id]/edit', { id: order.id })}
						class="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-chocolate-700 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
					>
						<Icon name="edit" class="size-4" />
						<span>Editar</span>
					</a>
				{/if}
				<OrderStatus status={order.status} />
			</div>
		</div>

		<!-- Cliente y entrega ---------------------------------------------------- -->
		<Card class="mb-3 p-4">
			<h2 class="text-base font-semibold text-chocolate-900">
				{customer?.name ?? 'Cliente sin ficha'}
			</h2>
			{#if customer?.phone || customer?.email}
				<p class="mt-1 text-sm text-chocolate-600">
					{[customer?.phone, customer?.email].filter(Boolean).join(' · ')}
				</p>
			{/if}

			<dl class="mt-3 grid grid-cols-2 gap-3 text-sm">
				<div>
					<dt class="text-xs text-chocolate-500">Entrega</dt>
					<dd class="mt-0.5 font-medium text-chocolate-900">
						{formatDateLabel(order.delivery_date)}
						<span class="font-normal text-chocolate-500">
							({relativeDayLabel(order.delivery_date)})
						</span>
					</dd>
				</div>
				<div>
					<dt class="text-xs text-chocolate-500">Franja</dt>
					<dd class="mt-0.5 font-medium text-chocolate-900">{order.delivery_slot ?? '—'}</dd>
				</div>
				<div class="col-span-2">
					<dt class="text-xs text-chocolate-500">Dirección</dt>
					<dd class="mt-0.5 font-medium text-chocolate-900">
						{order.delivery_address ?? 'Recogida en tienda'}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-chocolate-500">Canal</dt>
					<dd class="mt-0.5 font-medium text-chocolate-900">
						{CHANNEL_LABEL[order.channel]}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-chocolate-500">Registrado</dt>
					<dd class="mt-0.5 font-medium text-chocolate-900">
						{formatTimestamp(order.created_at)}
					</dd>
				</div>
			</dl>

			{#if order.notes}
				<p
					class="mt-3 rounded-xl bg-cream-100 px-3 py-2 text-sm text-chocolate-700 dark:bg-cream-200/70"
				>
					{order.notes}
				</p>
			{/if}
		</Card>

		<!-- Líneas --------------------------------------------------------------- -->
		<Card class="mb-3 p-4">
			<h2 class="mb-2 text-sm font-semibold text-chocolate-900">Pedido</h2>
			<ul class="divide-y divide-cream-300 dark:divide-white/8">
				{#each detail.lines as line (line.id)}
					<li class="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
						<div class="min-w-0">
							<p class="text-sm font-medium text-chocolate-900">
								{line.description || detail.productNames.get(line.product_id ?? '') || 'Producto'}
							</p>
							<p class="text-xs text-chocolate-500">
								{line.quantity} × {formatMoney(line.unit_price)}
								{#if line.discount_percent > 0}
									· −{line.discount_percent}%
								{/if}
								{#if line.notes}
									· {line.notes}
								{/if}
							</p>
						</div>
						<p class="shrink-0 text-sm font-medium text-chocolate-900 tabular-nums">
							{formatMoney(line.line_total)}
						</p>
					</li>
				{/each}
			</ul>

			<dl
				class="mt-3 flex flex-col gap-1 border-t border-cream-300 pt-3 text-sm dark:border-white/8"
			>
				<div class="flex justify-between">
					<dt class="text-chocolate-500">Subtotal</dt>
					<dd class="text-chocolate-900 tabular-nums">{formatMoney(order.subtotal)}</dd>
				</div>
				<div class="flex justify-between font-semibold">
					<dt class="text-chocolate-900">Total</dt>
					<dd class="text-chocolate-900 tabular-nums">{formatMoney(order.total)}</dd>
				</div>
			</dl>
		</Card>

		<!-- Cobros --------------------------------------------------------------- -->
		<Card class="mb-3 p-4">
			<div class="mb-2 flex items-baseline justify-between">
				<h2 class="text-sm font-semibold text-chocolate-900">Cobros</h2>
				<p class="text-sm tabular-nums {pending > 0 ? 'text-status-warn' : 'text-status-ok'}">
					{pending > 0 ? `Falta ${formatMoney(pending)}` : 'Cobrado'}
				</p>
			</div>

			{#if detail.payments.length > 0}
				<ul class="divide-y divide-cream-300 dark:divide-white/8">
					{#each detail.payments as payment (payment.id)}
						<li class="flex items-start justify-between gap-3 py-2">
							<div>
								<p class="text-sm font-medium text-chocolate-900">
									{formatMoney(payment.amount)}
									<span class="font-normal text-chocolate-500">
										· {PAYMENT_METHOD_LABEL[payment.method]}
									</span>
								</p>
								<p class="text-xs text-chocolate-500">
									{formatTimestamp(payment.paid_at)}
									{#if payment.reference}
										· {payment.reference}
									{/if}
								</p>
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-xs text-chocolate-500">Todavía no se ha cobrado nada.</p>
			{/if}

			{#if order.status !== 'cancelled' && pending > 0}
				<form class="mt-3 border-t border-cream-300 pt-3 dark:border-white/8" onsubmit={addPayment}>
					<p class="mb-2 text-xs font-medium text-chocolate-500">Registrar un cobro</p>
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<MoneyInput
							label="Importe a cobrar"
							bind:value={amount}
							hint="Ya viene el pendiente; cámbialo solo si cobras otra cantidad."
						/>
						<Select label="Método" bind:value={method}>
							{#each PAYMENT_METHODS as [value, label] (value)}
								<option {value}>{label}</option>
							{/each}
						</Select>
						<div class="sm:col-span-2">
							<Input
								label="Referencia"
								bind:value={reference}
								placeholder="Nº de transferencia, ticket…"
								hint="Opcional"
							/>
						</div>
					</div>

					{#if paymentError}
						<p class="mt-2 text-xs text-status-danger" role="alert">{paymentError}</p>
					{/if}

					<div class="mt-3">
						<Button type="submit" loading={savingPayment} disabled={!canSubmitPayment}>
							{amountCents && amountCents > 0
								? `Añadir cobro de ${formatMoney(amountCents)}`
								: 'Añadir cobro'}
						</Button>
					</div>
				</form>
			{/if}
		</Card>

		<!-- Acciones ------------------------------------------------------------- -->
		{#if nextStatuses(order.status).length > 0}
			<Card class="p-4">
				<h2 class="mb-2 text-sm font-semibold text-chocolate-900">Acciones</h2>
				<div class="flex flex-wrap gap-2">
					{#each nextStatuses(order.status) as status (status)}
						<Button
							variant={status === 'cancelled'
								? 'ghost'
								: status === 'delivered'
									? 'primary'
									: 'secondary'}
							disabled={statusBusy}
							onclick={() => advance(status)}
						>
							{ORDER_STATUS_ACTION[status]}
						</Button>
					{/each}
				</div>
				<p class="mt-2 text-[11px] text-chocolate-400">
					Los cambios de estado se guardan en el dispositivo y se sincronizan solos.
				</p>
				{#if statusError}
					<p class="mt-2 text-xs text-status-danger" role="alert">{statusError}</p>
				{/if}
			</Card>
		{/if}

		<!-- Eliminar ------------------------------------------------------------- -->
		{#if canDelete}
			<Card class="mt-3 p-4">
				<h2 class="mb-1 text-sm font-semibold text-chocolate-900">Eliminar pedido</h2>
				<p class="mb-3 text-xs text-chocolate-500">
					Dejará de aparecer en la lista de pedidos. Los cobros y el historial se conservan.
				</p>

				<form
					id="delete-order-form"
					method="POST"
					action="?/delete"
					use:enhance={() => {
						deleting = true;
						deleteError = null;
						return async ({ result, update }) => {
							if (result.type === 'redirect') await sync.sync();
							deleting = false;
							if (result.type === 'failure') {
								await update();
							} else if (result.type === 'error') {
								deleteError = 'No se pudo eliminar el pedido. Inténtalo de nuevo.';
								await update();
							} else {
								confirmingDelete = false;
								await update();
							}
						};
					}}
				>
					<Button
						type="button"
						variant="danger"
						disabled={!sync.online}
						onclick={() => {
							deleteError = null;
							confirmingDelete = true;
						}}
					>
						Eliminar pedido
					</Button>
				</form>

				{#if !sync.online}
					<p class="mt-2 text-xs text-chocolate-500">Necesitas conexión para eliminar un pedido.</p>
				{/if}
			</Card>

			<ConfirmDialog
				open={confirmingDelete}
				title={`¿Eliminar el pedido ${order.code}?`}
				description="Desaparecerá de la lista de pedidos en todos los dispositivos. Los cobros y el historial se conservan."
				confirmLabel="Sí, eliminar"
				confirmForm="delete-order-form"
				busy={deleting}
				error={deleteError ?? form?.error ?? null}
				oncancel={() => {
					if (deleting) return;
					confirmingDelete = false;
					deleteError = null;
				}}
			/>
		{/if}
	{/if}

	{#if detail}
		<ConfirmDialog
			open={confirmingCancel}
			title="¿Cancelar este pedido?"
			description="Quedará cancelado y no se podrá editar ni volver a cambiar de estado."
			confirmLabel="Sí, cancelar"
			busy={statusBusy}
			onconfirm={() => {
				confirmingCancel = false;
				void applyStatus('cancelled');
			}}
			oncancel={() => {
				if (statusBusy) return;
				confirmingCancel = false;
			}}
		/>
	{/if}
</main>
