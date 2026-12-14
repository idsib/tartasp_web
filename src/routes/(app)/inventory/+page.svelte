<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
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
	const deletedName = $derived(page.url.searchParams.get('deleted'));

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

<main class="mx-auto max-w-2xl px-4 py-5 pb-28 lg:max-w-6xl">
	{#if createdName}
		<div
			class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
			role="status"
		>
			<p>Ingrediente <strong class="font-semibold">{createdName}</strong> creado.</p>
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

	{#if deletedName}
		<div
			class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
			role="status"
		>
			<p>Ingrediente <strong class="font-semibold">{deletedName}</strong> eliminado.</p>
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
					class="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:bg-brand-600 dark:hover:bg-brand-500"
				>
					<Icon name="plus" class="size-4" />
					<span><span class="sr-only">+ </span>Ingrediente</span>
				</a>
			{/if}
		</div>

		{#if snapshot && snapshot.warehouses.length > 1}
			<label class="mb-3 flex items-center gap-2 text-sm text-chocolate-600">
				<span class="shrink-0">Almacén</span>
				<select
					bind:value={selectedWarehouseId}
					class="h-10 min-w-0 flex-1 rounded-xl border border-cream-300 bg-white px-3 text-sm text-chocolate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-chocolate-300/70 dark:bg-cream-200/80 dark:focus:border-brand-400"
				>
					{#each snapshot.warehouses as warehouse (warehouse.id)}
						<option value={warehouse.id}>{warehouse.name}</option>
					{/each}
				</select>
			</label>
		{/if}

		{#if snapshot && snapshot.lowStockCount > 0}
			<p
				class="mb-3 rounded-xl bg-status-warn/14 px-3.5 py-2.5 text-sm text-status-warn ring-1 ring-status-warn/25 ring-inset"
				role="status"
			>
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
							class="surface-card surface-card-interactive flex items-start justify-between gap-3 p-3.5"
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
