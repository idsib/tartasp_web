<script lang="ts">
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import { UNIT_LABEL } from './labels.js';
	import {
		adjustStock,
		type IngredientRow,
		type StockBalanceRow,
		type WasteReasonRow
	} from '#lib/client/inventory/repository.js';
	import type { Warehouses } from '#lib/client/db/schema.js';
	import { countDelta } from '#lib/domain/inventory/stock.js';
	import { formatQuantity, parseQuantityInput } from '#lib/core/units.js';
	import { stockMovementInputSchema } from '#lib/schemas/inventory.js';

	/**
	 * Manual stock movement form.
	 *
	 * Four intents, one ledger: an entry and an exit are both `adjustment` with
	 * different signs, waste is `waste` (with a reason) and a count stores the
	 * delta needed to match what was physically counted. The person never has
	 * to type a negative number.
	 */

	type Mode = 'entrada' | 'salida' | 'merma' | 'recuento';

	let {
		ingredient,
		warehouses,
		balances,
		wasteReasons,
		recordedBy,
		canAdjust
	}: {
		ingredient: IngredientRow;
		warehouses: Warehouses[];
		balances: StockBalanceRow[];
		wasteReasons: WasteReasonRow[];
		recordedBy: string | null;
		canAdjust: boolean;
	} = $props();

	const MODES: { value: Mode; label: string }[] = [
		{ value: 'entrada', label: 'Entrada' },
		{ value: 'salida', label: 'Salida' },
		{ value: 'merma', label: 'Merma' },
		{ value: 'recuento', label: 'Recuento' }
	];

	let mode = $state<Mode>('entrada');
	let warehouseId = $state('');
	let quantity = $state('');
	let wasteReasonId = $state('');
	let notes = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let success = $state<string | null>(null);

	$effect(() => {
		if (warehouseId === '' && warehouses.length > 0) {
			warehouseId =
				warehouses.find((warehouse) => warehouse.is_default)?.id ?? warehouses[0]?.id ?? '';
		}
	});

	const balance = $derived(balances.find((row) => row.warehouse_id === warehouseId) ?? null);
	const onHand = $derived(balance?.on_hand ?? 0);
	const reserved = $derived(balance?.reserved ?? 0);

	const parsedQuantity = $derived(parseQuantityInput(quantity));

	/** Signed movement the ledger needs for the selected intent. */
	const delta = $derived.by(() => {
		if (parsedQuantity === null) return null;
		if (mode === 'entrada') return parsedQuantity;
		if (mode === 'salida' || mode === 'merma') return -parsedQuantity;
		return countDelta(parsedQuantity, onHand);
	});

	const previewOnHand = $derived(
		delta === null ? null : Math.round((onHand + delta) * 1000) / 1000
	);

	const quantityLabel = $derived(
		mode === 'recuento'
			? 'Cantidad contada'
			: mode === 'entrada'
				? 'Cantidad que entra'
				: mode === 'merma'
					? 'Cantidad perdida'
					: 'Cantidad que sale'
	);

	const quantityHint = $derived.by(() => {
		if (mode === 'recuento') {
			return `Ahora hay ${formatQuantity(onHand, ingredient.unit)} en este almacén.`;
		}
		return `En ${UNIT_LABEL[ingredient.unit]}.`;
	});

	const canSubmit = $derived(
		canAdjust &&
			warehouseId !== '' &&
			!busy &&
			parsedQuantity !== null &&
			delta !== null &&
			delta !== 0 &&
			previewOnHand !== null &&
			previewOnHand >= 0
	);

	function selectMode(next: Mode) {
		mode = next;
		quantity = '';
		error = null;
		success = null;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		error = null;
		success = null;

		if (!canAdjust) {
			error = 'Tu usuario no tiene permiso para ajustar stock.';
			return;
		}
		if (parsedQuantity === null) {
			error = 'Escribe una cantidad válida (máximo 3 decimales).';
			return;
		}
		if (delta === null || delta === 0) {
			error =
				mode === 'recuento'
					? 'La cantidad contada coincide con el stock actual.'
					: 'La cantidad no puede ser 0.';
			return;
		}
		if (previewOnHand !== null && previewOnHand < 0) {
			error = `No hay existencias suficientes: quedan ${formatQuantity(onHand, ingredient.unit)}.`;
			return;
		}

		const type = mode === 'merma' ? 'waste' : mode === 'recuento' ? 'count' : 'adjustment';
		const parsed = stockMovementInputSchema.safeParse({
			ingredientId: ingredient.id,
			warehouseId,
			type,
			quantity: delta,
			wasteReasonId: type === 'waste' ? wasteReasonId || null : null,
			notes: notes.trim() || undefined
		});
		if (!parsed.success) {
			error = parsed.error.issues[0]?.message ?? 'Revisa los datos del movimiento.';
			return;
		}

		const resulting = previewOnHand ?? onHand + delta;
		busy = true;
		try {
			await adjustStock({
				ingredient,
				warehouseId,
				type,
				quantity: delta,
				wasteReasonId: type === 'waste' ? wasteReasonId : null,
				notes: notes.trim(),
				recordedBy
			});
			success = `${mode === 'recuento' ? 'Recuento guardado' : 'Movimiento registrado'}. Quedan ${formatQuantity(resulting, ingredient.unit)}.`;
			quantity = '';
			notes = '';
			wasteReasonId = '';
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'No se pudo registrar el movimiento.';
		} finally {
			busy = false;
		}
	}
</script>

<Card class="p-4">
	<h2 class="text-base font-semibold text-chocolate-900">Mover stock</h2>
	<p class="mt-1 text-sm text-chocolate-600">
		{#if canAdjust}
			Se guarda en el dispositivo y se sincroniza solo, incluso sin conexión.
		{:else}
			Puedes consultar el stock, pero no ajustarlo.
		{/if}
	</p>

	{#if canAdjust && warehouses.length > 0}
		<form class="mt-4 flex flex-col gap-3" onsubmit={submit}>
			<div class="grid grid-cols-4 gap-1" role="group" aria-label="Tipo de movimiento">
				{#each MODES as option (option.value)}
					<button
						type="button"
						aria-pressed={mode === option.value}
						onclick={() => selectMode(option.value)}
						class="h-10 rounded-lg text-xs font-medium transition-colors
						       {mode === option.value
							? 'bg-chocolate-900 text-white'
							: 'bg-chocolate-100 text-chocolate-800 hover:bg-chocolate-200'}"
					>
						{option.label}
					</button>
				{/each}
			</div>

			{#if warehouses.length > 1}
				<Select label="Almacén" bind:value={warehouseId} required>
					{#each warehouses as warehouse (warehouse.id)}
						<option value={warehouse.id}>{warehouse.name}</option>
					{/each}
				</Select>
			{/if}

			<Input
				label={quantityLabel}
				bind:value={quantity}
				inputmode="decimal"
				hint={quantityHint}
				placeholder="0"
			/>

			{#if mode === 'merma'}
				<Select label="Motivo de la merma" bind:value={wasteReasonId} required>
					<option value="">Elige un motivo</option>
					{#each wasteReasons as reason (reason.id)}
						<option value={reason.id}>{reason.name}</option>
					{/each}
				</Select>
			{/if}

			<Input label="Nota" bind:value={notes} placeholder="Opcional: proveedor, lote, incidencia…" />

			{#if previewOnHand !== null && delta !== null && delta !== 0}
				<p
					class="rounded-lg px-3 py-2 text-sm {previewOnHand < 0
						? 'bg-status-danger/15 text-status-danger'
						: 'bg-cream-100 text-chocolate-700'}"
					role="status"
				>
					{#if previewOnHand < 0}
						No hay existencias suficientes: quedan
						<span class="font-semibold tabular-nums">{formatQuantity(onHand, ingredient.unit)}</span
						>.
					{:else}
						{#if mode === 'recuento'}
							Diferencia: <span class="font-semibold tabular-nums"
								>{delta > 0 ? '+' : ''}{formatQuantity(delta, ingredient.unit)}</span
							>
							·
						{/if}
						Quedarán
						<span class="font-semibold tabular-nums"
							>{formatQuantity(previewOnHand, ingredient.unit)}</span
						>
						{#if reserved > 0}
							<span class="text-chocolate-500">
								({formatQuantity(previewOnHand - reserved, ingredient.unit)} disponibles)
							</span>
						{/if}
					{/if}
				</p>
			{/if}

			{#if error}
				<p class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger" role="alert">
					{error}
				</p>
			{/if}

			{#if success}
				<p class="rounded-lg bg-status-ok/15 px-3 py-2 text-sm text-status-ok" role="status">
					{success}
				</p>
			{/if}

			<Button type="submit" loading={busy} disabled={!canSubmit} fullWidth>
				Registrar movimiento
			</Button>
		</form>
	{:else if canAdjust}
		<p class="mt-3 rounded-lg bg-status-warn/15 px-3 py-2 text-sm text-status-warn" role="status">
			No hay almacenes sincronizados en este dispositivo.
		</p>
	{/if}
</Card>
