<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import OrderStatus from '#lib/components/orders/order-status.svelte';
	import {
		watchOrdersOverview,
		watchPendingSyncCount,
		type OrderOverview
	} from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney } from '#lib/core/money.js';
	import { formatDateLabel, relativeDayLabel, today } from '#lib/core/dates.js';

	/**
	 * Order list.
	 *
	 * Reads from Dexie (filled by the sync engine), so it renders instantly and
	 * keeps working offline. Opening the page kicks a sync so the list is fresh
	 * whenever there is a network.
	 */

	let orders = $state<OrderOverview[]>([]);
	let pendingWrites = $state(0);
	let loaded = $state(false);

	const reference = today();
	const createdCode = $derived(page.url.searchParams.get('created'));
	const deletedCode = $derived(page.url.searchParams.get('deleted'));

	/** Deliveries still ahead of us, soonest first. */
	const upcoming = $derived(
		orders.filter(
			({ order }) =>
				order.delivery_date >= reference &&
				order.status !== 'delivered' &&
				order.status !== 'cancelled'
		)
	);
	/** Everything else: delivered, cancelled or past its delivery date. */
	const history = $derived(orders.filter((entry) => !upcoming.includes(entry)));

	const totalPending = $derived(
		orders
			.filter(({ order }) => order.status !== 'cancelled')
			.reduce((sum, { order }) => sum + Math.max(0, order.total - order.paid_total), 0)
	);

	$effect(() => {
		const ordersSubscription = watchOrdersOverview().subscribe({
			next: (rows) => {
				orders = rows;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer la lista de pedidos', error);
				loaded = true;
			}
		});
		const pendingSubscription = watchPendingSyncCount().subscribe({
			next: (count) => (pendingWrites = count)
		});

		void sync.sync();

		return () => {
			ordersSubscription.unsubscribe();
			pendingSubscription.unsubscribe();
		};
	});

	function dismissBanner() {
		void goto(resolve('orders'), { replaceState: true });
	}

	/** Head-count style summary shown under the title. */
	function orderCountLabel(count: number): string {
		return count === 1 ? '1 pedido' : `${count} pedidos`;
	}
</script>

<svelte:head>
	<title>Pedidos · Tartas Paola</title>
</svelte:head>

<TopBar title="Pedidos" />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	{#if createdCode}
		<div
			class="mb-4 flex items-start justify-between gap-3 rounded-lg bg-status-ok/15 px-3 py-2 text-sm text-status-ok"
			role="status"
		>
			<p>Pedido <strong class="font-semibold">{createdCode}</strong> registrado correctamente.</p>
			<button
				type="button"
				class="shrink-0 font-medium"
				onclick={dismissBanner}
				aria-label="Cerrar"
			>
				✕
			</button>
		</div>
	{/if}

	{#if deletedCode}
		<div
			class="mb-4 flex items-start justify-between gap-3 rounded-lg bg-chocolate-100 px-3 py-2 text-sm text-chocolate-700"
			role="status"
		>
			<p>Pedido <strong class="font-semibold">{deletedCode}</strong> eliminado.</p>
			<button
				type="button"
				class="shrink-0 font-medium"
				onclick={dismissBanner}
				aria-label="Cerrar"
			>
				✕
			</button>
		</div>
	{/if}

	{#if pendingWrites > 0}
		<p class="mb-4 rounded-lg bg-status-warn/15 px-3 py-2 text-xs text-status-warn" role="status">
			{pendingWrites === 1
				? '1 cambio pendiente de sincronizar'
				: `${pendingWrites} cambios pendientes de sincronizar`}
			{#if !sync.online}
				· se enviarán al recuperar la conexión
			{/if}
		</p>
	{/if}

	<div class="mb-4 flex items-center justify-between gap-3">
		<div>
			<p class="text-sm text-chocolate-500">
				{orderCountLabel(orders.length)} · pendiente de cobro
				<span class="font-semibold text-chocolate-900">{formatMoney(totalPending)}</span>
			</p>
		</div>
		<div class="flex shrink-0 items-center gap-2">
			<a
				href={resolve('orders/customers')}
				class="inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-3 text-sm font-medium text-chocolate-900 transition-colors hover:bg-chocolate-200"
			>
				Clientes
			</a>
			<a
				href={resolve('orders/new')}
				class="inline-flex h-11 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400"
			>
				+ Nuevo
			</a>
		</div>
	</div>

	{#if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando pedidos…</p>
	{:else if orders.length === 0}
		<EmptyState
			description="Registra el primer pedido con cliente, fecha de entrega, líneas y cobros."
		>
			Todavía no hay pedidos
		</EmptyState>
	{:else}
		{#each [{ title: 'Próximas entregas', rows: upcoming }, { title: 'Historial', rows: history }] as group (group.title)}
			{#if group.rows.length > 0}
				<section class="mb-5" aria-label={group.title}>
					<h2 class="mb-2 text-xs font-semibold tracking-wide text-chocolate-500 uppercase">
						{group.title}
					</h2>

					<ul class="flex flex-col gap-2">
						{#each group.rows as { order, customer } (order.id)}
							<li>
								<a
									href={resolve('/(app)/orders/[id]', { id: order.id })}
									class="flex items-start justify-between gap-3 rounded-[--radius-card] border border-cream-300 bg-white p-3.5 shadow-sm transition-colors hover:bg-cream-50 dark:bg-cream-100 dark:hover:bg-cream-200"
								>
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-2">
											<span class="font-mono text-xs text-chocolate-500">{order.code}</span>
											<OrderStatus status={order.status} />
										</div>
										<p class="mt-1 truncate text-sm font-medium text-chocolate-900">
											{customer?.name ?? 'Cliente sin ficha'}
										</p>
										<p class="mt-0.5 text-xs text-chocolate-500">
											{formatDateLabel(order.delivery_date)} · {relativeDayLabel(
												order.delivery_date
											)}
											{#if order.delivery_slot}
												· {order.delivery_slot}
											{/if}
										</p>
									</div>

									<div class="shrink-0 text-right">
										<p class="text-sm font-semibold text-chocolate-900 tabular-nums">
											{formatMoney(order.total)}
										</p>
										{#if order.status !== 'cancelled'}
											{@const pending = order.total - order.paid_total}
											<p
												class="text-xs tabular-nums {pending > 0
													? 'text-status-warn'
													: 'text-status-ok'}"
											>
												{pending > 0 ? `Falta ${formatMoney(pending)}` : 'Cobrado'}
											</p>
										{/if}
									</div>
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}
	{/if}
</main>
