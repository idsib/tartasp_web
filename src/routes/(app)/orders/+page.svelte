<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import OrderPaymentStatus from '#lib/components/orders/order-payment-status.svelte';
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

	/** Orders still ahead of us, soonest first. */
	const upcoming = $derived(orders.filter(({ order }) => order.delivery_date >= reference));
	/** Everything else: past its delivery date. */
	const history = $derived(orders.filter((entry) => !upcoming.includes(entry)));

	const totalPending = $derived(
		orders.reduce((sum, { order, paidTotal }) => sum + Math.max(0, order.total - paidTotal), 0)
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

<main class="mx-auto max-w-2xl px-4 py-5 pb-28">
	{#if createdCode}
		<div
			class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-status-ok/14 px-3.5 py-2.5 text-sm text-status-ok ring-1 ring-status-ok/25 ring-inset"
			role="status"
		>
			<p>Pedido <strong class="font-semibold">{createdCode}</strong> registrado correctamente.</p>
			<button
				type="button"
				class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg hover:bg-status-ok/15"
				onclick={dismissBanner}
				aria-label="Cerrar"
			>
				<Icon name="close" class="size-4" />
			</button>
		</div>
	{/if}

	{#if deletedCode}
		<div
			class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
			role="status"
		>
			<p>Pedido <strong class="font-semibold">{deletedCode}</strong> eliminado.</p>
			<button
				type="button"
				class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg hover:bg-chocolate-200 dark:hover:bg-white/10"
				onclick={dismissBanner}
				aria-label="Cerrar"
			>
				<Icon name="close" class="size-4" />
			</button>
		</div>
	{/if}

	{#if pendingWrites > 0}
		<p
			class="mb-4 rounded-xl bg-status-warn/14 px-3.5 py-2.5 text-xs font-medium text-status-warn ring-1 ring-status-warn/25 ring-inset"
			role="status"
		>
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
				href={resolve('invoices')}
				class="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-chocolate-100 px-3.5 text-sm font-medium text-chocolate-900 transition-colors hover:bg-chocolate-200 dark:bg-cream-200 dark:hover:bg-cream-300"
			>
				<Icon name="wallet" class="size-4" />
				<span>Facturas</span>
			</a>
			<a
				href={resolve('orders/customers')}
				class="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-chocolate-100 px-3.5 text-sm font-medium text-chocolate-900 transition-colors hover:bg-chocolate-200 dark:bg-cream-200 dark:hover:bg-cream-300"
			>
				<Icon name="users" class="size-4" />
				<span>Clientes</span>
			</a>
			<a
				href={resolve('orders/new')}
				class="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:bg-brand-600 dark:hover:bg-brand-500"
			>
				<Icon name="plus" class="size-4" />
				<span>Nuevo</span>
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
		{#each [{ title: 'Próximos pedidos', rows: upcoming }, { title: 'Historial', rows: history }] as group (group.title)}
			{#if group.rows.length > 0}
				<section class="mb-5" aria-label={group.title}>
					<h2 class="mb-2.5 text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
						{group.title}
					</h2>

					<ul class="flex flex-col gap-2">
						{#each group.rows as { order, customer, paidTotal } (order.id)}
							{@const pending = order.total - paidTotal}
							<li>
								<a
									href={resolve('/(app)/orders/[id]', { id: order.id })}
									class="surface-card surface-card-interactive flex items-start justify-between gap-3 p-3.5"
								>
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-2">
											<span class="font-mono text-xs text-chocolate-500">{order.code}</span>
											<OrderPaymentStatus paid={paidTotal >= order.total} />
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
										<p
											class="text-xs tabular-nums {pending > 0
												? 'text-status-warn'
												: 'text-status-ok'}"
										>
											{pending > 0 ? `Falta ${formatMoney(pending)}` : 'Cobrado'}
										</p>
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
