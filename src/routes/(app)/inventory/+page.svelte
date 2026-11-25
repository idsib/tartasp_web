<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import { UNIT_LABEL } from '#lib/components/inventory/labels.js';
	import {
		watchInventory,
		type InventoryItem,
		type InventorySnapshot
	} from '#lib/client/inventory/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney, formatUnitPrice } from '#lib/core/money.js';
	import { formatQuantity } from '#lib/core/units.js';
	import type { PageProps } from './$types';

	/**
	 * Stock overview.
	 *
	 * One row per ingredient with its balance in the selected warehouse. Reads
	 * come from Dexie, so the screen opens instantly and keeps working offline;
	 * the actual movements are queued from the ingredient detail screen.
	 */

	let { data }: PageProps = $props();

	let snapshot = $state<InventorySnapshot | null>(null);
	let loaded = $state(false);
	let query = $state('');
	let selectedWarehouseId = $state('');

	const canRead = $derived(data.user.permissions.includes('inventory.read'));
	const canWrite = $derived(data.user.permissions.includes('catalog.write'));
	const createdName = $derived(page.url.searchParams.get('created'));

	$effect(() => {
		const warehouseId = selectedWarehouseId || null;

		const subscription = watchInventory(warehouseId).subscribe({
			next: (value) => {
				snapshot = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer el inventario', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const items = $derived(snapshot?.items ?? []);

	const visibleItems = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (needle === '') return items;
		return items.filter((item) => {
			const { name, sku, barcode } = item.ingredient;
			return [name, sku, barcode ?? ''].some((field) => field.toLowerCase().includes(needle));
		});
	});

	function dismissBanner() {
		void goto(resolve('inventory'), { replaceState: true });
	}

	function stockValue(item: InventoryItem): number {
		return Math.round(item.onHand * item.ingredient.unit_cost);
	}
</script>

<svelte:head>
	<title>Stock · Tartas Paola</title>
</svelte:head>

<TopBar title="Stock" />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	{#if createdName}
		<div
			class="mb-4 flex items-start justify-between gap-3 rounded-lg bg-chocolate-100 px-3 py-2 text-sm text-chocolate-700"
			role="status"
		>
			<p>Ingrediente <strong class="font-semibold">{createdName}</strong> creado.</p>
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

	{#if !canRead}
		<EmptyState description="Pide a un administrador que active el permiso de inventario.">
			Sin acceso al inventario
		</EmptyState>
	{:else}
		<div class="mb-4 flex items-center justify-between gap-3">
			<p class="text-sm text-chocolate-500">
				{items.length === 1 ? '1 ingrediente' : `${items.length} ingredientes`}
				{#if snapshot}
					· valor
					<span class="font-semibold text-chocolate-900">
						{formatMoney(snapshot.totalValue)}
					</span>
				{/if}
			</p>
			{#if canWrite}
				<a
					href={resolve('inventory/new')}
					class="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400"
				>
					+ Ingrediente
				</a>
			{/if}
		</div>

		{#if snapshot && snapshot.warehouses.length > 1}
			<label class="mb-3 flex items-center gap-2 text-sm text-chocolate-600">
				<span class="shrink-0">Almacén</span>
				<select
					bind:value={selectedWarehouseId}
					class="h-10 min-w-0 flex-1 rounded-lg border border-cream-300 bg-white px-3 text-sm text-chocolate-900 outline-none focus:border-chocolate-600 focus:ring-2 focus:ring-chocolate-600/30 dark:bg-cream-200"
				>
					{#each snapshot.warehouses as warehouse (warehouse.id)}
						<option value={warehouse.id}>{warehouse.name}</option>
					{/each}
				</select>
			</label>
		{/if}

		{#if snapshot && snapshot.lowStockCount > 0}
			<p class="mb-3 rounded-lg bg-status-warn/15 px-3 py-2 text-sm text-status-warn" role="status">
				{snapshot.lowStockCount === 1
					? '1 ingrediente está en el mínimo o por debajo'
					: `${snapshot.lowStockCount} ingredientes están en el mínimo o por debajo`}
			</p>
		{/if}

		{#if items.length > 0}
			<div class="mb-3">
				<Input
					type="search"
					label="Buscar"
					bind:value={query}
					placeholder="Nombre, SKU o código de barras"
				/>
			</div>
		{/if}

		{#if !loaded}
			<p class="py-8 text-center text-sm text-chocolate-500">Cargando inventario…</p>
		{:else if items.length === 0}
			<EmptyState
				description="Da de alta la harina, la mantequilla o los envases que quieras contar. El stock se mueve con entradas, salidas, mermas y recuentos."
			>
				Todavía no hay ingredientes
			</EmptyState>
		{:else if visibleItems.length === 0}
			<p class="py-8 text-center text-sm text-chocolate-500">
				Ningún ingrediente coincide con «{query}».
			</p>
		{:else}
			<ul class="flex flex-col gap-2">
				{#each visibleItems as item (item.ingredient.id)}
					{@const ingredient = item.ingredient}
					<li>
						<a
							href={resolve('/(app)/inventory/[id]', { id: ingredient.id })}
							class="flex items-start justify-between gap-3 rounded-[--radius-card] border border-cream-300 bg-white p-3.5 shadow-sm transition-colors hover:bg-cream-50 dark:bg-cream-100 dark:hover:bg-cream-200"
						>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="truncate text-sm font-medium text-chocolate-900">
										{ingredient.name}
									</span>
									{#if item.lowStock}
										<StatusBadge value="Bajo mínimo" variant="warn" />
									{/if}
									{#if !ingredient.active}
										<StatusBadge value="Inactivo" variant="neutral" />
									{/if}
								</div>
								<p class="mt-1 text-xs text-chocolate-500">
									Mínimo {formatQuantity(ingredient.min_stock, ingredient.unit)}
									· {formatUnitPrice(ingredient.unit_cost, UNIT_LABEL[ingredient.unit])}
								</p>
								{#if ingredient.storage_note}
									<p class="mt-0.5 truncate text-xs text-chocolate-400">
										{ingredient.storage_note}
									</p>
								{/if}
							</div>

							<div class="shrink-0 text-right">
								<p class="text-sm font-semibold text-chocolate-900 tabular-nums">
									{formatQuantity(item.onHand, ingredient.unit)}
								</p>
								{#if item.reserved > 0}
									<p class="text-xs text-chocolate-500 tabular-nums">
										{formatQuantity(item.reserved, ingredient.unit)} reservado
									</p>
								{/if}
								{#if item.onHand > 0}
									<p class="mt-0.5 text-xs text-chocolate-400 tabular-nums">
										{formatMoney(stockValue(item))}
									</p>
								{/if}
							</div>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</main>
