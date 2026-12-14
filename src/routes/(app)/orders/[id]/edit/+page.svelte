<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import OrderForm from '#lib/components/orders/order-form.svelte';
	import { watchOrderDetail, type OrderDetailResult } from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { centsToInput } from '#lib/core/money.js';
	import type { PageProps } from './$types';

	/**
	 * Edit an order.
	 *
	 * The values come from the local cache (Dexie), like the rest of the app, so
	 * the form opens instantly. Saving needs a connection: the lines and the
	 * totals are rewritten by a PostgreSQL function in one transaction.
	 */

	let { form }: PageProps = $props();

	const orderId = $derived(page.params.id ?? '');
	let result = $state<OrderDetailResult | null>(null);

	$effect(() => {
		const id = orderId;
		if (!id) return;

		const subscription = watchOrderDetail(id).subscribe({
			next: (value) => (result = value),
			error: (error) => {
				console.error('No se pudo leer el pedido', error);
				result = { state: 'missing' };
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const detail = $derived(result?.state === 'ok' ? result.detail : null);

	const initial = $derived.by(() => {
		if (!detail) return null;
		const { order, customer, lines, productNames } = detail;
		return {
			customerId: order.customer_id,
			customerName: customer?.name,
			channel: order.channel,
			deliveryDate: order.delivery_date,
			deliverySlot: order.delivery_slot ?? '',
			deliveryAddress: order.delivery_address ?? '',
			notes: order.notes ?? '',
			lines: lines.map((line) => ({
				productId: line.product_id ?? undefined,
				description: line.description || productNames.get(line.product_id ?? '') || 'Producto',
				quantity: String(line.quantity),
				unitPrice: centsToInput(line.unit_price),
				discountPercent: String(line.discount_percent),
				notes: line.notes ?? ''
			}))
		};
	});
</script>

<svelte:head>
	<title>{detail ? `Editar ${detail.order.code}` : 'Editar pedido'} · Tartas Paola</title>
</svelte:head>

<TopBar
	title={detail ? `Editar ${detail.order.code}` : 'Editar pedido'}
	subtitle="Pedidos"
	back={resolve('/(app)/orders/[id]', { id: orderId })}
/>

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	{#if !result}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando pedido…</p>
	{:else if result.state === 'deleted'}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">Este pedido está eliminado.</p>
			<a
				href={resolve('orders')}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver a pedidos
			</a>
		</div>
	{:else if result.state === 'missing' || !initial}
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
	{:else if detail && detail.order.status === 'cancelled'}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">
				Un pedido cancelado no se puede modificar.
			</p>
			<a
				href={resolve('/(app)/orders/[id]', { id: detail.order.id })}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver al pedido
			</a>
		</div>
	{:else if detail}
		<OrderForm
			mode="edit"
			action="?/update"
			submitLabel="Guardar cambios"
			cancelOrderId={detail.order.id}
			{initial}
			formError={form?.error ?? null}
		/>
	{/if}
</main>
