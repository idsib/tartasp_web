<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import Icon, { type IconName } from '#lib/components/ui/icon.svelte';
	import OrderStatus from '#lib/components/orders/order-status.svelte';
	import { movementLabel } from '#lib/components/inventory/labels.js';
	import {
		watchDashboard,
		type DashboardSnapshot,
		type DeliveryEntry,
		type MovementEntry
	} from '#lib/client/dashboard/repository.js';
	import { deleteStockMovement } from '#lib/client/inventory/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney } from '#lib/core/money.js';
	import { formatDateLabel, formatTime, relativeDayLabel, today } from '#lib/core/dates.js';
	import { formatQuantity } from '#lib/core/units.js';
	import { isManualMovement } from '#lib/domain/inventory/stock.js';
	import type { PageProps } from './$types';

	/**
	 * Home screen.
	 *
	 * Reads the same Dexie cache as the rest of the app (filled by the sync
	 * engine), so it renders instantly, keeps working offline and updates by
	 * itself when orders, payments or stock movements arrive.
	 */

	let { data }: PageProps = $props();

	let snapshot = $state<DashboardSnapshot | null>(null);
	let loaded = $state(false);

	const reference = today();
	const canReadInventory = $derived(data.user.permissions.includes('inventory.read'));
	const canWriteOrders = $derived(data.user.permissions.includes('orders.write'));
	const canAdjust = $derived(data.user.permissions.includes('inventory.adjust'));
	const todayLabel = $derived(relativeDayLabel(reference));

	let pendingMovement = $state<MovementEntry | null>(null);
	let deletingMovement = $state(false);
	let movementError = $state<string | null>(null);

	const movementDeleteDescription = $derived.by(() => {
		const entry = pendingMovement;
		if (!entry) return '';

		const { movement, ingredient } = entry;
		const label = movementLabel(movement.type, movement.quantity);
		const quantity = ingredient
			? formatQuantity(movement.quantity, ingredient.unit)
			: String(movement.quantity);
		const sign = movement.quantity > 0 ? '+' : '';
		return `${label} de ${sign}${quantity} de ${ingredient?.name ?? 'un ingrediente'}. El saldo se corrige solo y el movimiento queda registrado en la auditoría.`;
	});

	async function confirmDeleteMovement() {
		if (!pendingMovement) return;

		deletingMovement = true;
		movementError = null;
		try {
			await deleteStockMovement(pendingMovement.movement.id);
			pendingMovement = null;
		} catch (error) {
			movementError = error instanceof Error ? error.message : 'No se pudo borrar el movimiento.';
		} finally {
			deletingMovement = false;
		}
	}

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

	/** Only the two sections the home screen links to. */
	type KpiRoute = 'orders' | 'inventory';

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

		const items: Kpi[] = [
			{
				label: 'Entregas hoy',
				value: String(current.dueToday),
				hint:
					current.overdue > 0
						? `${plural(current.overdue, 'atrasado', 'atrasados')}`
						: current.nextDelivery
							? `Próxima ${relativeDayLabel(current.nextDelivery, reference)}`
							: 'Sin próximos pedidos',
				route: 'orders',
				icon: 'delivery',
				iconTone:
					current.overdue > 0
						? 'bg-status-danger/14 text-status-danger'
						: 'bg-brand-500/12 text-brand-600 dark:bg-brand-400/15 dark:text-brand-300',
				valueTone: 'text-chocolate-900',
				hintTone: current.overdue > 0 ? 'text-status-danger' : 'text-chocolate-500'
			},
			{
				label: 'Pendiente de cobro',
				value: formatMoney(current.pendingAmount),
				hint: `${plural(current.open, 'pedido abierto', 'pedidos abiertos')}`,
				route: 'orders',
				icon: 'wallet',
				iconTone: 'bg-status-warn/14 text-status-warn',
				valueTone: 'text-chocolate-900',
				hintTone: 'text-chocolate-500'
			},
			{
				label: 'En cocina',
				value: String(current.inKitchen),
				hint:
					current.ready > 0
						? `${plural(current.ready, 'listo', 'listos')} para entregar`
						: 'Nada listo todavía',
				route: 'orders',
				icon: 'kitchen',
				iconTone: 'bg-status-info/14 text-status-info',
				valueTone: 'text-chocolate-900',
				hintTone: current.ready > 0 ? 'text-status-info' : 'text-chocolate-500'
			}
		];

		if (canReadInventory) {
			const lowStockCount = snapshot?.lowStockCount ?? 0;
			items.push({
				label: 'Bajo mínimo',
				value: String(lowStockCount),
				hint:
					lowStockCount > 0
						? 'Reponer cuanto antes'
						: (snapshot?.ingredientCount ?? 0) > 0
							? 'Todo por encima del mínimo'
							: 'Sin ingredientes',
				route: 'inventory',
				icon: 'stock-alert',
				iconTone:
					lowStockCount > 0
						? 'bg-status-warn/14 text-status-warn'
						: 'bg-status-ok/14 text-status-ok',
				valueTone: lowStockCount > 0 ? 'text-status-warn' : 'text-chocolate-900',
				hintTone: lowStockCount > 0 ? 'text-status-warn' : 'text-chocolate-500'
			});
		}

		return items;
	});

	const isEmpty = $derived(
		loaded &&
			(snapshot?.summary.open ?? 0) === 0 &&
			(snapshot?.todayDeliveries.length ?? 0) === 0 &&
			(snapshot?.recentMovements.length ?? 0) === 0 &&
			(snapshot?.lowStockCount ?? 0) === 0 &&
			(snapshot?.ingredientCount ?? 0) === 0
	);
</script>

{#snippet deliveryRow(entry: DeliveryEntry, late: boolean)}
	{@const order = entry.order}
	{@const pending = order.total - order.paid_total}
	<li>
		<a
			href={resolve('/(app)/orders/[id]', { id: order.id })}
			class="surface-card surface-card-interactive flex items-start justify-between gap-3 p-3.5"
		>
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-mono text-xs text-chocolate-500">{order.code}</span>
					<OrderStatus status={order.status} />
					{#if late}
						<StatusBadge value="Atrasado" variant="danger" />
					{/if}
				</div>
				<p class="mt-1 truncate text-sm font-medium text-chocolate-900">
					{entry.customer?.name ?? 'Cliente sin ficha'}
				</p>
				<p class="mt-0.5 text-xs text-chocolate-500">
					{formatDateLabel(order.delivery_date)} · {relativeDayLabel(
						order.delivery_date,
						reference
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
				<p class="text-xs tabular-nums {pending > 0 ? 'text-status-warn' : 'text-status-ok'}">
					{pending > 0 ? `Falta ${formatMoney(pending)}` : 'Cobrado'}
				</p>
			</div>
		</a>
	</li>
{/snippet}

<svelte:head>
	<title>Inicio · Tartas Paola</title>
</svelte:head>

<TopBar title="Inicio" />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28">
	<div class="mb-5 flex items-end justify-between gap-3">
		<div class="min-w-0">
			<h2 class="truncate text-lg font-bold tracking-tight text-chocolate-900">
				Hola, {data.user.fullName}
			</h2>
			<p class="text-sm text-chocolate-500 capitalize">{todayLabel}</p>
		</div>
		{#if canWriteOrders}
			<a
				href={resolve('orders/new')}
				class="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:bg-brand-600 dark:hover:bg-brand-500"
			>
				<Icon name="plus" class="size-4" />
				<span>Pedido</span>
			</a>
		{/if}
	</div>

	{#if sync.pendingWrites > 0}
		<p
			class="mb-4 rounded-xl bg-status-warn/15 px-3.5 py-2.5 text-xs font-medium text-status-warn ring-1 ring-status-warn/25 ring-inset"
			role="status"
		>
			{sync.pendingWrites === 1
				? '1 cambio pendiente de sincronizar'
				: `${sync.pendingWrites} cambios pendientes de sincronizar`}
			{#if !sync.online}
				· se enviarán al recuperar la conexión
			{/if}
		</p>
	{/if}

	<section class="mb-6" aria-label="Resumen del día">
		{#if !loaded}
			<p class="py-6 text-center text-sm text-chocolate-500">Cargando resumen…</p>
		{:else}
			<ul class="grid grid-cols-2 gap-3">
				{#each kpis as kpi (kpi.label)}
					<li>
						<a href={resolve(kpi.route)} class="surface-card surface-card-interactive block p-4">
							<div class="flex items-start justify-between gap-2">
								<p class="text-xs font-medium text-chocolate-500">{kpi.label}</p>
								<span
									class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg {kpi.iconTone}"
								>
									<Icon name={kpi.icon} class="size-4" />
								</span>
							</div>
							<p class="mt-1.5 text-2xl font-bold tracking-tight tabular-nums {kpi.valueTone}">
								{kpi.value}
							</p>
							<p class="mt-0.5 truncate text-xs {kpi.hintTone}">{kpi.hint}</p>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if isEmpty}
		<section aria-label="Primeros pasos">
			<div
				class="flex flex-col items-center rounded-[--radius-card] border border-dashed border-cream-300/90 bg-cream-100/55 px-6 py-10 text-center dark:border-white/10 dark:bg-cream-100/60"
			>
				<div
					class="flex size-16 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 ring-1 ring-brand-500/20 dark:bg-brand-400/12 dark:text-brand-300 dark:ring-brand-300/20"
					aria-hidden="true"
				>
					<Icon name="cupcake" class="size-8" />
				</div>
				<p class="mt-3 text-sm font-semibold text-chocolate-800">Todo listo para empezar</p>
				<p class="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-chocolate-500">
					Registra el primer pedido y da de alta los ingredientes: aquí verás las entregas del día,
					el dinero pendiente y el stock bajo mínimo.
				</p>
			</div>
		</section>
	{:else}
		<section class="mb-6" aria-label="Entregas de hoy">
			<div class="mb-2.5 flex items-center justify-between gap-3">
				<h2 class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">Hoy</h2>
				<a
					href={resolve('orders')}
					class="inline-flex items-center gap-1 text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
				>
					<span>Ver pedidos</span>
					<Icon name="arrow-right" class="size-3.5" />
				</a>
			</div>

			{#if (snapshot?.lateDeliveries.length ?? 0) > 0}
				<p class="mb-2 text-xs font-medium text-status-danger">
					Entregas atrasadas: resuélvelas o avisa al cliente.
				</p>
				<ul class="mb-2 flex flex-col gap-2">
					{#each snapshot?.lateDeliveries ?? [] as entry (entry.order.id)}
						{@render deliveryRow(entry, true)}
					{/each}
				</ul>
			{/if}

			{#if (snapshot?.todayDeliveries.length ?? 0) > 0}
				<ul class="flex flex-col gap-2">
					{#each snapshot?.todayDeliveries ?? [] as entry (entry.order.id)}
						{@render deliveryRow(entry, false)}
					{/each}
				</ul>
			{:else if (snapshot?.lateDeliveries.length ?? 0) === 0}
				<p
					class="rounded-xl border border-cream-300/60 bg-cream-100/60 px-3.5 py-3 text-sm text-chocolate-500 dark:border-white/6 dark:bg-cream-100/60"
				>
					Sin entregas para hoy. Puedes adelantar trabajo de la sección Cocina.
				</p>
			{/if}
		</section>

		<section class="mb-6" aria-label="En cocina">
			<div class="mb-2.5 flex items-center justify-between gap-3">
				<h2 class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">Cocina</h2>
				{#if summary && summary.inKitchen > (snapshot?.kitchenQueue.length ?? 0)}
					<span class="text-xs text-chocolate-500">
						{summary.inKitchen} en total
					</span>
				{/if}
			</div>

			{#if (snapshot?.kitchenQueue.length ?? 0) > 0}
				<ul class="flex flex-col gap-2">
					{#each snapshot?.kitchenQueue ?? [] as entry (entry.order.id)}
						{@render deliveryRow(entry, false)}
					{/each}
				</ul>
			{:else}
				<p
					class="rounded-xl border border-cream-300/60 bg-cream-100/60 px-3.5 py-3 text-sm text-chocolate-500 dark:border-white/6 dark:bg-cream-100/60"
				>
					Nada pendiente de producir para los próximos días.
				</p>
			{/if}
		</section>

		{#if canReadInventory}
			<section class="mb-6" aria-label="Stock">
				<div class="mb-2.5 flex items-center justify-between gap-3">
					<h2 class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">Stock</h2>
					<a
						href={resolve('inventory')}
						class="inline-flex items-center gap-1 text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
					>
						<span>Ver stock</span>
						<Icon name="arrow-right" class="size-3.5" />
					</a>
				</div>

				{#if (snapshot?.lowStock.length ?? 0) > 0}
					<ul class="flex flex-col gap-2">
						{#each snapshot?.lowStock ?? [] as alert (alert.ingredient.id)}
							<li>
								<a
									href={resolve('/(app)/inventory/[id]', { id: alert.ingredient.id })}
									class="surface-card surface-card-interactive flex items-center justify-between gap-3 p-3.5"
								>
									<div class="min-w-0 flex-1">
										<p class="truncate text-sm font-medium text-chocolate-900">
											{alert.ingredient.name}
										</p>
										<p class="mt-0.5 text-xs text-chocolate-500">
											Mínimo {formatQuantity(alert.ingredient.min_stock, alert.ingredient.unit)}
										</p>
									</div>
									<div class="shrink-0 text-right">
										<p class="text-sm font-semibold text-status-warn tabular-nums">
											{formatQuantity(alert.onHand, alert.ingredient.unit)}
										</p>
										<p class="text-[11px] text-chocolate-500">en stock</p>
									</div>
								</a>
							</li>
						{/each}
					</ul>

					{#if snapshot && snapshot.lowStockCount > snapshot.lowStock.length}
						<p class="mt-2 text-xs text-chocolate-500">
							Y {snapshot.lowStockCount - snapshot.lowStock.length} ingrediente(s) más bajo mínimo.
						</p>
					{/if}
				{:else if (snapshot?.ingredientCount ?? 0) === 0}
					<p
						class="rounded-xl border border-cream-300/60 bg-cream-100/60 px-3.5 py-3 text-sm text-chocolate-500 dark:border-white/6 dark:bg-cream-100/60"
					>
						Todavía no hay ingredientes dados de alta.
					</p>
				{:else}
					<p
						class="rounded-xl border border-cream-300/60 bg-cream-100/60 px-3.5 py-3 text-sm text-chocolate-500 dark:border-white/6 dark:bg-cream-100/60"
					>
						Todo el stock está por encima del mínimo.
					</p>
				{/if}

				{#if (snapshot?.recentMovements.length ?? 0) > 0}
					<h3 class="mt-5 mb-2 text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
						Últimos movimientos
					</h3>
					<ul class="surface-card px-3.5 py-1">
						{#each snapshot?.recentMovements ?? [] as entry (entry.movement.id)}
							{@const ingredient = entry.ingredient}
							{@const quantity = entry.movement.quantity}
							<li
								class="flex items-start justify-between gap-3 border-b border-cream-200 py-2.5 last:border-b-0 dark:border-white/8"
							>
								<div class="min-w-0">
									<p class="truncate text-sm font-medium text-chocolate-900">
										{ingredient?.name ?? 'Ingrediente'}
									</p>
									<p class="mt-0.5 text-xs text-chocolate-500">
										{movementLabel(entry.movement.type, quantity)}
										· {relativeDayLabel(entry.movement.occurred_at.slice(0, 10), reference)}
										{formatTime(entry.movement.occurred_at)}
									</p>
								</div>
								<div class="flex shrink-0 items-center gap-1.5">
									<p
										class="text-sm font-semibold tabular-nums {quantity < 0
											? 'text-status-danger'
											: 'text-status-ok'}"
									>
										{quantity > 0 ? '+' : ''}{ingredient
											? formatQuantity(quantity, ingredient.unit)
											: quantity}
									</p>
									{#if canAdjust && isManualMovement(entry.movement.type)}
										<button
											type="button"
											class="inline-flex size-9 items-center justify-center rounded-lg text-chocolate-400 transition-colors hover:bg-status-danger/10 hover:text-status-danger"
											aria-label={`Borrar movimiento de ${ingredient?.name ?? 'Ingrediente'}`}
											onclick={() => {
												movementError = null;
												pendingMovement = entry;
											}}
										>
											<Icon name="trash" class="size-4" />
										</button>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
					{#if snapshot && snapshot.warehouseName}
						<p class="mt-2 text-[11px] text-chocolate-400">
							Existencias de {snapshot.warehouseName}.
						</p>
					{/if}
				{/if}
			</section>
		{/if}
	{/if}

	<ConfirmDialog
		open={pendingMovement !== null}
		title="¿Borrar este movimiento?"
		description={movementDeleteDescription}
		confirmLabel="Sí, borrar"
		busy={deletingMovement}
		error={movementError}
		onconfirm={confirmDeleteMovement}
		oncancel={() => {
			if (deletingMovement) return;
			pendingMovement = null;
			movementError = null;
		}}
	/>
</main>
