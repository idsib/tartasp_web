<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import StockAdjustForm from '#lib/components/inventory/stock-adjust-form.svelte';
	import {
		MOVEMENT_TYPE_VARIANT,
		UNIT_LABEL,
		movementLabel
	} from '#lib/components/inventory/labels.js';
	import { watchInventoryDetail, type InventoryDetail } from '#lib/client/inventory/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatTimestamp } from '#lib/core/dates.js';
	import { formatUnitPrice } from '#lib/core/money.js';
	import { formatQuantity } from '#lib/core/units.js';
	import { isLowStock } from '#lib/domain/inventory/stock.js';
	import type { PageProps } from './$types';

	/**
	 * Ingredient detail: current balance per warehouse, the manual movement
	 * form and the recent ledger. The ledger is append-only, so "editing" stock
	 * always means adding a corrective movement.
	 */

	let { data }: PageProps = $props();

	const ingredientId = $derived(page.params.id ?? '');

	let detail = $state<InventoryDetail | null>(null);
	let loaded = $state(false);

	const canWrite = $derived(data.user.permissions.includes('catalog.write'));
	const canAdjust = $derived(data.user.permissions.includes('inventory.adjust'));
	const updated = $derived(page.url.searchParams.get('updated') === '1');

	$effect(() => {
		const id = ingredientId;
		if (!id) return;

		const subscription = watchInventoryDetail(id).subscribe({
			next: (value) => {
				detail = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer el ingrediente', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const ingredient = $derived(detail?.ingredient ?? null);

	const defaultBalance = $derived.by(() => {
		if (!detail) return null;
		const warehouse = detail.warehouses.find((candidate) => candidate.is_default);
		return detail.balances.find((row) => row.warehouse_id === warehouse?.id) ?? null;
	});

	const lowStock = $derived(
		ingredient !== null &&
			ingredient.active &&
			isLowStock(defaultBalance?.on_hand ?? 0, ingredient.min_stock)
	);

	const wasteReasonNames = $derived(
		new Map((detail?.wasteReasons ?? []).map((reason) => [reason.id, reason.name]))
	);

	function balanceFor(warehouseId: string) {
		return detail?.balances.find((row) => row.warehouse_id === warehouseId) ?? null;
	}

	function signedQuantity(quantity: number): string {
		const formatted = formatQuantity(quantity, ingredient?.unit ?? 'unit');
		return quantity > 0 ? `+${formatted}` : formatted;
	}
</script>

<svelte:head>
	<title>{ingredient ? `${ingredient.name} · Stock` : 'Ingrediente'} · Tartas Paola</title>
</svelte:head>

<TopBar title={ingredient ? ingredient.name : 'Ingrediente'} />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	{#if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando ingrediente…</p>
	{:else if !detail || !ingredient}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">
				Este ingrediente todavía no está en este dispositivo.
			</p>
			<p class="mt-1 text-xs text-chocolate-500">
				Si acabas de crearlo, espera a que termine la sincronización.
			</p>
			<a
				href={resolve('inventory')}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver a stock
			</a>
		</div>
	{:else}
		<div class="mb-4 flex items-center justify-between gap-2">
			<a
				href={resolve('inventory')}
				class="-ml-2 inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium text-chocolate-600 hover:bg-chocolate-100"
			>
				← Stock
			</a>
			{#if canWrite}
				<a
					href={resolve('/(app)/inventory/[id]/edit', { id: ingredient.id })}
					class="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-chocolate-700 hover:bg-chocolate-100"
				>
					Editar
				</a>
			{/if}
		</div>

		{#if updated}
			<p class="mb-3 rounded-lg bg-status-ok/15 px-3 py-2 text-sm text-status-ok" role="status">
				Ingrediente actualizado.
			</p>
		{/if}

		{#if sync.pendingWrites > 0}
			<p class="mb-3 rounded-lg bg-status-warn/15 px-3 py-2 text-xs text-status-warn" role="status">
				{sync.pendingWrites === 1
					? '1 movimiento pendiente de sincronizar'
					: `${sync.pendingWrites} movimientos pendientes de sincronizar`}
				{#if !sync.online}
					· se enviarán al recuperar la conexión
				{/if}
			</p>
		{/if}

		<div class="mb-3">
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-lg font-semibold text-chocolate-900">{ingredient.name}</h2>
				{#if lowStock}
					<StatusBadge value="Bajo mínimo" variant="warn" />
				{/if}
				{#if !ingredient.active}
					<StatusBadge value="Inactivo" variant="neutral" />
				{/if}
			</div>
			<p class="mt-1 text-xs text-chocolate-500">
				<span class="font-mono">{ingredient.sku}</span>
				· {UNIT_LABEL[ingredient.unit]}
				· {formatUnitPrice(ingredient.unit_cost, UNIT_LABEL[ingredient.unit])}
				{#if ingredient.barcode}
					· {ingredient.barcode}
				{/if}
			</p>
			{#if ingredient.storage_note}
				<p class="mt-1 text-xs text-chocolate-400">{ingredient.storage_note}</p>
			{/if}
		</div>

		{#if lowStock}
			<p class="mb-3 rounded-lg bg-status-warn/15 px-3 py-2 text-sm text-status-warn" role="status">
				Queda en el mínimo o por debajo ({formatQuantity(ingredient.min_stock, ingredient.unit)}).
			</p>
		{/if}

		<!-- Existencias por almacén ------------------------------------------- -->
		<Card class="mb-3 p-4">
			<h2 class="text-base font-semibold text-chocolate-900">Existencias</h2>

			{#if detail.warehouses.length === 0}
				<p class="mt-2 text-sm text-chocolate-500">
					No hay almacenes sincronizados en este dispositivo.
				</p>
			{:else}
				<ul class="mt-3 flex flex-col gap-3">
					{#each detail.warehouses as warehouse (warehouse.id)}
						{@const balance = balanceFor(warehouse.id)}
						{@const onHand = balance?.on_hand ?? 0}
						{@const reserved = balance?.reserved ?? 0}
						<li class="flex items-start justify-between gap-3">
							<div class="min-w-0">
								<p class="text-sm font-medium text-chocolate-900">
									{warehouse.name}
									{#if warehouse.is_default}
										<span class="ml-1 text-xs font-normal text-chocolate-500">Principal</span>
									{/if}
								</p>
								{#if reserved > 0}
									<p class="mt-0.5 text-xs text-chocolate-500">
										{formatQuantity(reserved, ingredient.unit)} reservado · {formatQuantity(
											onHand - reserved,
											ingredient.unit
										)} disponible
									</p>
								{:else}
									<p class="mt-0.5 text-xs text-chocolate-500">Sin reservas</p>
								{/if}
							</div>
							<p class="shrink-0 text-base font-semibold text-chocolate-900 tabular-nums">
								{formatQuantity(onHand, ingredient.unit)}
							</p>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>

		<div class="mb-3">
			<StockAdjustForm
				{ingredient}
				warehouses={detail.warehouses}
				balances={detail.balances}
				wasteReasons={detail.wasteReasons}
				recordedBy={data.user.id}
				{canAdjust}
			/>
		</div>

		<!-- Historial ---------------------------------------------------------- -->
		<Card class="p-4">
			<h2 class="text-base font-semibold text-chocolate-900">Últimos movimientos</h2>

			{#if detail.movements.length === 0}
				<p class="mt-2 text-sm text-chocolate-500">
					Todavía no hay movimientos. El primero puede ser una entrada de compra o un recuento.
				</p>
			{:else}
				<ul class="mt-3 divide-y divide-cream-300" aria-label="Movimientos de stock">
					{#each detail.movements as movement (movement.id)}
						<li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<StatusBadge
										value={movementLabel(movement.type, movement.quantity)}
										variant={MOVEMENT_TYPE_VARIANT[movement.type]}
									/>
									<span class="text-xs text-chocolate-500">
										{formatTimestamp(movement.occurred_at)}
									</span>
								</div>
								{#if movement.type === 'waste' && movement.ref_id}
									<p class="mt-1 text-xs text-chocolate-600">
										{wasteReasonNames.get(movement.ref_id) ?? 'Merma'}
									</p>
								{/if}
								{#if movement.notes}
									<p class="mt-1 truncate text-xs text-chocolate-500">{movement.notes}</p>
								{/if}
							</div>
							<p
								class="shrink-0 text-sm font-semibold tabular-nums {movement.quantity > 0
									? 'text-status-ok'
									: 'text-status-danger'}"
							>
								{signedQuantity(movement.quantity)}
							</p>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>
	{/if}
</main>
