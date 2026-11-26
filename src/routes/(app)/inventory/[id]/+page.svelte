<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import StockAdjustForm from '#lib/components/inventory/stock-adjust-form.svelte';
	import {
		MOVEMENT_TYPE_VARIANT,
		UNIT_LABEL,
		movementLabel
	} from '#lib/components/inventory/labels.js';
	import {
		deleteStockMovement,
		watchInventoryDetail,
		type InventoryDetail,
		type StockMovementRow
	} from '#lib/client/inventory/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatTimestamp } from '#lib/core/dates.js';
	import { formatUnitPrice } from '#lib/core/money.js';
	import { formatQuantity } from '#lib/core/units.js';
	import { isLowStock, isManualMovement } from '#lib/domain/inventory/stock.js';
	import type { PageProps } from './$types';

	/**
	 * Ingredient detail: current balance per warehouse, the manual movement
	 * form and the recent ledger. The ledger is append-only, so "editing" stock
	 * always means adding a corrective movement.
	 */

	let { data, form }: PageProps = $props();

	const ingredientId = $derived(page.params.id ?? '');

	let detail = $state<InventoryDetail | null>(null);
	let loaded = $state(false);
	let pendingDelete = $state(false);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let pendingMovement = $state<StockMovementRow | null>(null);
	let deletingMovement = $state(false);
	let movementError = $state<string | null>(null);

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

	const isDeleted = $derived(Boolean(ingredient?.deleted_at));
	const canDelete = $derived(canWrite && !isDeleted);

	const deleteDescription = $derived.by(() => {
		if (!ingredient) return '';
		const base =
			'Dejará de aparecer en el stock y en los avisos del inicio. Su historial de movimientos se conserva.';
		const onHand = defaultBalance?.on_hand ?? 0;
		return onHand > 0
			? `${base} Ahora tiene ${formatQuantity(onHand, ingredient.unit)} en stock.`
			: base;
	});

	const movementDeleteDescription = $derived.by(() => {
		const movement = pendingMovement;
		if (!movement) return '';
		const label = movementLabel(movement.type, movement.quantity);
		const quantity = ingredient
			? formatQuantity(movement.quantity, ingredient.unit)
			: String(movement.quantity);
		const sign = movement.quantity > 0 ? '+' : '';
		return `${label} de ${sign}${quantity}. El saldo se corrige solo y el movimiento queda registrado en la auditoría.`;
	});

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

	async function confirmDeleteMovement() {
		if (!pendingMovement) return;

		deletingMovement = true;
		movementError = null;
		try {
			await deleteStockMovement(pendingMovement.id);
			pendingMovement = null;
		} catch (error) {
			movementError = error instanceof Error ? error.message : 'No se pudo borrar el movimiento.';
		} finally {
			deletingMovement = false;
		}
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
		{#if isDeleted}
			<p
				class="mb-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
				role="status"
			>
				Este ingrediente está eliminado. Su historial se conserva, pero no admite movimientos
				nuevos.
			</p>
		{/if}

		<div class="mb-4 flex items-center justify-between gap-2">
			<a
				href={resolve('inventory')}
				class="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
			>
				<Icon name="arrow-left" class="size-4" />
				<span>Stock</span>
			</a>
			{#if canDelete}
				<div class="flex items-center gap-1">
					<a
						href={resolve('/(app)/inventory/[id]/edit', { id: ingredient.id })}
						class="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-chocolate-700 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
					>
						<Icon name="edit" class="size-4" />
						<span>Editar</span>
					</a>
					<button
						type="button"
						class="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-status-danger transition-colors hover:bg-status-danger/10"
						onclick={() => {
							deleteError = null;
							pendingDelete = true;
						}}
					>
						<Icon name="trash" class="size-4" />
						<span>Eliminar</span>
					</button>
				</div>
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

		{#if !isDeleted}
			<div class="mb-3">
				<StockAdjustForm
					{ingredient}
					warehouses={detail.warehouses}
					balances={detail.balances}
					recordedBy={data.user.id}
					{canAdjust}
				/>
			</div>
		{/if}

		<!-- Historial ---------------------------------------------------------- -->
		<Card class="p-4">
			<h2 class="text-base font-semibold text-chocolate-900">Últimos movimientos</h2>

			{#if detail.movements.length === 0}
				<p class="mt-2 text-sm text-chocolate-500">
					Todavía no hay movimientos. El primero puede ser una entrada de compra o un recuento.
				</p>
			{:else}
				<ul
					class="mt-3 divide-y divide-cream-300 dark:divide-white/8"
					aria-label="Movimientos de stock"
				>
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
							<div class="flex shrink-0 items-center gap-1.5">
								<p
									class="text-sm font-semibold tabular-nums {movement.quantity > 0
										? 'text-status-ok'
										: 'text-status-danger'}"
								>
									{signedQuantity(movement.quantity)}
								</p>
								{#if canAdjust && isManualMovement(movement.type)}
									<button
										type="button"
										class="inline-flex size-9 items-center justify-center rounded-lg text-chocolate-400 transition-colors hover:bg-status-danger/10 hover:text-status-danger"
										aria-label={`Borrar ${movementLabel(movement.type, movement.quantity)} del ${formatTimestamp(movement.occurred_at)}`}
										onclick={() => {
											movementError = null;
											pendingMovement = movement;
										}}
									>
										<Icon name="trash" class="size-4" />
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>

		<form
			id="delete-ingredient-form"
			method="POST"
			action="?/delete"
			use:enhance={() => {
				deleting = true;
				deleteError = null;
				return async ({ result, update }) => {
					deleting = false;
					if (result.type === 'failure') {
						await update();
					} else if (result.type === 'error') {
						deleteError = 'No se pudo eliminar el ingrediente. Inténtalo de nuevo.';
						await update();
					} else {
						pendingDelete = false;
						await sync.sync();
						await update();
					}
				};
			}}
		></form>

		<ConfirmDialog
			open={pendingDelete}
			title={`¿Eliminar ${ingredient.name}?`}
			description={deleteDescription}
			confirmLabel="Sí, eliminar"
			confirmForm="delete-ingredient-form"
			busy={deleting}
			error={deleteError ?? form?.error ?? null}
			oncancel={() => {
				if (deleting) return;
				pendingDelete = false;
				deleteError = null;
			}}
		/>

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
	{/if}
</main>
