<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Icon, { type IconName } from '#lib/components/ui/icon.svelte';
	import OrderPaymentStatus from '#lib/components/orders/order-payment-status.svelte';
	import { watchDashboard, type DashboardSnapshot } from '#lib/client/dashboard/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney } from '#lib/core/money.js';
	import { relativeDayLabel, today } from '#lib/core/dates.js';
	import type { PageProps } from './$types';

	/**
	 * Home screen.
	 *
	 * Reads the same Dexie cache as the rest of the app (filled by the sync
	 * engine), so it renders instantly, keeps working offline and updates by
	 * itself when orders or payments arrive.
	 */

	let { data }: PageProps = $props();

	let snapshot = $state<DashboardSnapshot | null>(null);
	let loaded = $state(false);

	const reference = today();
	const canWriteOrders = $derived(data.user.permissions.includes('orders.write'));
	const can = (permission: string) => data.user.permissions.includes(permission);

	type QuickAction = {
		href: string;
		label: string;
		icon: IconName;
		primary?: boolean;
	};

	/**
	 * Shortcuts to the places a shift opens most. Facturas has no tab of its
	 * own, so this is its front door.
	 */
	const quickActions = $derived.by(() => {
		const actions: (QuickAction | null)[] = [
			canWriteOrders
				? { href: resolve('orders/new'), label: 'Nuevo pedido', icon: 'plus', primary: true }
				: null,
			can('orders.read') ? { href: resolve('invoices'), label: 'Facturas', icon: 'wallet' } : null,
			can('orders.read')
				? { href: resolve('calendar'), label: 'Calendario', icon: 'calendar' }
				: null,
			can('reports.read')
				? { href: resolve('expenses'), label: 'Nuevo gasto', icon: 'expenses' }
				: null
		];
		return actions.filter((action): action is QuickAction => action !== null);
	});
	const todayLabel = $derived(relativeDayLabel(reference));

	$effect(() => {
		const subscription = watchDashboard().subscribe({
			next: (value) => {
				snapshot = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer el resumen de inicio', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const summary = $derived(snapshot?.summary ?? null);

	/** Sections the home screen links to. */
	type KpiRoute = 'orders' | 'expenses';

	type Kpi = {
		label: string;
		value: string;
		hint: string;
		route: KpiRoute;
		icon: IconName;
		iconTone: string;
		valueTone: string;
		hintTone: string;
	};

	const kpis = $derived.by<Kpi[]>(() => {
		const current = summary;
		if (!current) return [];

		const plural = (count: number, one: string, many: string) =>
			count === 1 ? `1 ${one}` : `${count} ${many}`;
		const monthSpent = snapshot?.monthSpent ?? 0;
		const monthCollected = snapshot?.monthCollected ?? 0;
		const monthProfit = snapshot?.monthProfit ?? 0;
		const monthExpenseCount = snapshot?.monthExpenseCount ?? 0;

		return [
			{
				label: 'Pendiente de cobro',
				value: formatMoney(current.pendingAmount),
				hint:
					current.pendingOrders === 0
						? 'Todo cobrado'
						: plural(current.pendingOrders, 'pedido por cobrar', 'pedidos por cobrar'),
				route: 'orders',
				icon: 'wallet',
				iconTone:
					current.pendingAmount === 0
						? 'bg-status-ok/14 text-status-ok'
						: 'bg-status-warn/14 text-status-warn',
				valueTone: 'text-chocolate-900',
				hintTone: 'text-chocolate-500'
			},
			{
				label: 'Cobros',
				value: formatMoney(snapshot?.collectedToday ?? 0),
				hint:
					(snapshot?.collectedTodayCount ?? 0) > 0
						? plural(snapshot?.collectedTodayCount ?? 0, 'cobro registrado', 'cobros registrados')
						: 'Sin cobros hoy',
				route: 'orders',
				icon: 'wallet',
				iconTone: 'bg-status-ok/14 text-status-ok',
				valueTone: (snapshot?.collectedToday ?? 0) > 0 ? 'text-status-ok' : 'text-chocolate-900',
				hintTone: 'text-chocolate-500'
			},
			{
				label: 'Total gastado',
				value: formatMoney(monthSpent),
				hint:
					monthExpenseCount > 0
						? plural(monthExpenseCount, 'compra este mes', 'compras este mes')
						: 'Sin gastos este mes',
				route: 'expenses',
				icon: 'expenses',
				iconTone: 'bg-status-danger/14 text-status-danger',
				valueTone: 'text-status-danger',
				hintTone: 'text-chocolate-500'
			},
			{
				label: 'Beneficio mensual',
				value: formatMoney(monthProfit),
				hint: `${formatMoney(monthCollected)} cobrado − ${formatMoney(monthSpent)} gastado`,
				route: 'expenses',
				icon: 'wallet',
				iconTone:
					monthProfit >= 0
						? 'bg-status-ok/14 text-status-ok'
						: 'bg-status-danger/14 text-status-danger',
				valueTone: monthProfit >= 0 ? 'text-status-ok' : 'text-status-danger',
				hintTone: 'text-chocolate-500'
			}
		];
	});

	const isEmpty = $derived(loaded && (snapshot?.summary.orderCount ?? 0) === 0);
</script>

<svelte:head>
	<title>Inicio · Tartas Paola</title>
</svelte:head>

<TopBar title="Inicio" />

<main class="mx-auto max-w-3xl px-4 py-5 pb-28 sm:px-5 sm:py-6 lg:max-w-7xl">
	<div class="mb-4 min-w-0 sm:mb-5">
		<p class="text-sm font-medium text-chocolate-500 capitalize">{todayLabel}</p>
		<h2 class="truncate text-2xl font-bold tracking-tight text-chocolate-900 sm:text-3xl">
			Hola, {data.user.fullName.split(' ')[0]}
		</h2>
	</div>

	{#if quickActions.length > 0}
		<nav aria-label="Accesos rápidos" class="mb-6 sm:mb-7">
			<ul class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- hrefs are resolved in the script -->
				{#each quickActions as action (action.label)}
					<li>
						<a
							href={action.href}
							class="quick-action {action.primary ? 'quick-action-primary' : ''}"
						>
							<span class="quick-action-icon" aria-hidden="true">
								<Icon name={action.icon} class="size-5" />
							</span>
							<span class="min-w-0">{action.label}</span>
						</a>
					</li>
				{/each}
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</ul>
		</nav>
	{/if}

	<section class="mb-6" aria-label="Resumen del negocio">
		{#if !loaded}
			<p class="py-6 text-center text-sm text-chocolate-500">Cargando resumen…</p>
		{:else}
			<ul class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
				{#each kpis as kpi (kpi.label)}
					<li class="min-w-0">
						<a
							href={resolve(kpi.route)}
							class="surface-card surface-card-interactive block h-full min-w-0 p-3.5 sm:p-5"
						>
							<div class="flex items-start justify-between gap-1.5 sm:gap-2">
								<p
									class="min-w-0 text-[11px] leading-tight font-medium text-chocolate-500 sm:text-xs lg:text-sm"
								>
									{kpi.label}
								</p>
								<span
									class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg sm:size-8 {kpi.iconTone}"
								>
									<Icon name={kpi.icon} class="size-4 sm:size-[18px]" />
								</span>
							</div>
							<p
								class="mt-2 text-[clamp(1.05rem,4.4vw,1.75rem)] leading-tight font-bold tracking-tight break-words tabular-nums {kpi.valueTone}"
							>
								{kpi.value}
							</p>
							<p
								class="mt-1.5 text-[11px] leading-tight break-words sm:text-xs lg:text-sm {kpi.hintTone}"
							>
								{kpi.hint}
							</p>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if loaded && isEmpty}
		<section aria-label="Primeros pasos">
			<div class="flex flex-col items-center px-6 py-8 text-center">
				<div
					class="flex size-16 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 ring-1 ring-brand-500/20 dark:bg-brand-400/12 dark:text-brand-300 dark:ring-brand-300/20"
					aria-hidden="true"
				>
					<Icon name="cupcake" class="size-8" />
				</div>
				<p class="mt-3 text-sm font-semibold text-chocolate-800">Todo listo para empezar</p>
				<p class="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-chocolate-500">
					Registra el primer pedido: aquí verás el dinero pendiente, los cobros, los pedidos de hoy,
					el gasto del mes y el beneficio.
				</p>
			</div>
		</section>
	{:else if loaded}
		<section class="mb-6" aria-label="Pedidos de hoy">
			<div class="mb-2.5 flex items-center justify-between gap-3">
				<h2 class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
					Pedidos de hoy
				</h2>
				<a
					href={resolve('orders')}
					class="inline-flex items-center gap-1 text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
				>
					<span>Ver pedidos</span>
					<Icon name="arrow-right" class="size-3.5" />
				</a>
			</div>

			{#if (snapshot?.todaysOrders.length ?? 0) > 0}
				<ul class="flex flex-col gap-2">
					{#each snapshot?.todaysOrders ?? [] as order (order.id)}
						<li>
							<a
								href={resolve('/(app)/orders/[id]', { id: order.id })}
								class="surface-card surface-card-interactive flex items-center justify-between gap-3 p-3.5"
							>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium text-chocolate-900">
										{order.customerName}
									</p>
									<p class="mt-0.5 text-xs text-chocolate-500">
										{order.code}{#if order.deliverySlot}
											· {order.deliverySlot}{/if}
									</p>
								</div>
								<div class="shrink-0 text-right">
									<p class="text-sm font-semibold text-chocolate-900 tabular-nums">
										{formatMoney(order.total)}
									</p>
									<OrderPaymentStatus paid={order.paidTotal >= order.total} />
								</div>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p
					class="rounded-xl border border-cream-300/60 bg-cream-100/60 px-3.5 py-3 text-sm text-chocolate-500 dark:border-white/6 dark:bg-cream-100/60"
				>
					No hay pedidos para hoy.
				</p>
			{/if}
		</section>
	{/if}
</main>
