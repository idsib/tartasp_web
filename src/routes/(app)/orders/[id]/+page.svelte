<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import OrderPaymentStatus from '#lib/components/orders/order-payment-status.svelte';
	import { CHANNEL_LABEL, PAYMENT_METHOD_LABEL } from '#lib/components/orders/labels.js';
	import {
		watchOrderDetail,
		recordPayment,
		revokeOrderPayments,
		type OrderDetailResult
	} from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney } from '#lib/core/money.js';
	import { formatDateLabel, formatTimestamp, relativeDayLabel } from '#lib/core/dates.js';
	import type { PaymentMethod } from '#lib/domain/orders/order.js';
	import type { PageProps } from './$types';

	/**
	 * Order detail.
	 *
	 * Everything is read from Dexie. The two mutations offered here (record or
	 * revoke a collection) are queued in the outbox and reach Supabase on their
	 * own, so the screen works with no signal.
	 */

	let { data, form }: PageProps = $props();

	const orderId = $derived(page.params.id ?? '');

	let result = $state<OrderDetailResult | null>(null);
	let loaded = $state(false);
	const detail = $derived(result?.state === 'ok' ? result.detail : null);

	/** Deleting is a permissioned operation; the server checks it too. */
	const canDelete = $derived(data.user.permissions.includes('orders.cancel'));

	let method = $state('cash');
	let paymentError = $state<string | null>(null);
	let paymentBusy = $state(false);
	let confirmingUnpaid = $state(false);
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
		return detail.payments
			.filter((payment) => !payment.deleted_at)
			.reduce((sum, payment) => sum + payment.amount, 0);
	});

	const pending = $derived(detail ? detail.order.total - paidTotal : 0);
	const livePayments = $derived(detail?.payments.filter((payment) => !payment.deleted_at) ?? []);

	/** Marking paid records the outstanding balance as a collection. */
	async function markPaid() {
		if (!detail || pending <= 0) return;

		paymentBusy = true;
		paymentError = null;
		try {
			await recordPayment({
				orderId: detail.order.id,
				amount: pending,
				method: method as PaymentMethod,
				recordedBy: data.user.id
			});
			void sync.sync();
		} catch (error) {
			paymentError = error instanceof Error ? error.message : 'No se pudo marcar como cobrado.';
		} finally {
			paymentBusy = false;
		}
	}

	async function markUnpaid() {
		if (!detail) return;

		paymentBusy = true;
		paymentError = null;
		try {
			await revokeOrderPayments(detail.order.id);
			confirmingUnpaid = false;
			void sync.sync();
		} catch (error) {
			paymentError = error instanceof Error ? error.message : 'No se pudo marcar como no cobrado.';
		} finally {
			paymentBusy = false;
		}
	}
</script>

<svelte:head>
	<title>{detail ? `${detail.order.code} · Pedidos` : 'Pedido'} · Tartas Paola</title>
</svelte:head>

<TopBar
	title={detail ? detail.order.code : 'Pedido'}
	subtitle={detail?.customer?.name ?? 'Pedidos'}
	back={resolve('orders')}
/>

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
				class="-ml-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
			>
				<Icon name="arrow-left" class="size-4" />
				<span>Pedidos</span>
			</a>
			<div class="flex items-center gap-2">
				{#if order.status !== 'cancelled'}
					<a
						href={resolve('/(app)/orders/[id]/edit', { id: order.id })}
						class="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-chocolate-700 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
					>
						<Icon name="edit" class="size-4" />
						<span>Editar</span>
					</a>
				{/if}
				<OrderPaymentStatus paid={pending <= 0} />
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

			{#if livePayments.length > 0}
				<ul class="divide-y divide-cream-300 dark:divide-white/8">
					{#each livePayments as payment (payment.id)}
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

			<div
				class="mt-3 flex flex-wrap items-end gap-2 border-t border-cream-300 pt-3 dark:border-white/8"
			>
				{#if pending > 0}
					<div class="min-w-40 flex-1">
						<Select label="Método" bind:value={method}>
							{#each PAYMENT_METHODS as [value, label] (value)}
								<option {value}>{label}</option>
							{/each}
						</Select>
					</div>
					<Button onclick={markPaid} loading={paymentBusy}>
						<Icon name="wallet" class="size-4" />
						<span>Marcar cobrado</span>
					</Button>
				{/if}
				{#if livePayments.length > 0}
					<Button
						variant="secondary"
						disabled={paymentBusy}
						onclick={() => {
							paymentError = null;
							confirmingUnpaid = true;
						}}
					>
						<span>Marcar no cobrado</span>
					</Button>
				{/if}
			</div>

			{#if paymentError}
				<p class="mt-2 text-xs text-status-danger" role="alert">{paymentError}</p>
			{/if}
		</Card>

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
			open={confirmingUnpaid}
			title="¿Marcar como no cobrado?"
			description="Se anularán los cobros registrados de este pedido y volverá a aparecer como pendiente de cobro. El historial se conserva en la auditoría."
			confirmLabel="Sí, anular cobros"
			busy={paymentBusy}
			error={paymentError}
			onconfirm={markUnpaid}
			oncancel={() => {
				if (paymentBusy) return;
				confirmingUnpaid = false;
				paymentError = null;
			}}
		/>
	{/if}
</main>
