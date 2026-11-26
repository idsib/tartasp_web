<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import MoneyInput from '#lib/components/ui/money-input.svelte';
	import { UNITS, quantityToInput, type Unit } from '#lib/core/units.js';
	import { centsToInput } from '#lib/core/money.js';
	import { UNIT_LABEL } from './labels.js';

	/**
	 * Ingredient form, shared by "new ingredient" and "edit ingredient".
	 *
	 * The parent mounts it only once the values are available, so the `$state`
	 * initialisers run exactly once with real data; later edits belong to the
	 * person typing, not to the incoming props.
	 */

	type Initial = {
		name: string;
		unit: Unit;
		minStock: number;
		unitCost: number;
		barcode: string;
		storageNote: string;
		active: boolean;
	};

	let {
		mode = 'create',
		action = '?/save',
		submitLabel = 'Guardar ingrediente',
		cancelHref,
		initial,
		formError = null
	}: {
		mode?: 'create' | 'edit';
		action?: string;
		submitLabel?: string;
		cancelHref: string;
		initial?: Initial;
		formError?: string | null;
	} = $props();

	const start = untrack(() => initial);
	const isEdit = untrack(() => mode === 'edit');

	let name = $state(start?.name ?? '');
	let unit = $state<string>(start?.unit ?? 'kg');
	let minStock = $state(start ? quantityToInput(start.minStock) : '0');
	let unitCost = $state(start ? centsToInput(start.unitCost) : '0,00');
	let barcode = $state(start?.barcode ?? '');
	let storageNote = $state(start?.storageNote ?? '');
	let active = $state(start?.active ?? true);
	let busy = $state(false);
</script>

<form
	method="POST"
	{action}
	use:enhance={() => {
		busy = true;
		return async ({ update }) => {
			busy = false;
			await update();
		};
	}}
	class="flex flex-col gap-4"
>
	{#if formError}
		<p class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger" role="alert">
			{formError}
		</p>
	{/if}

	<Card class="flex flex-col gap-3 p-4">
		<Input label="Nombre" name="name" bind:value={name} required placeholder="Harina de trigo" />

		<div class="grid grid-cols-2 gap-3">
			<Select label="Unidad" name="unit" bind:value={unit} required>
				{#each UNITS as option (option)}
					<option value={option}>{UNIT_LABEL[option]}</option>
				{/each}
			</Select>
			<Input
				label="Stock mínimo"
				name="minStock"
				bind:value={minStock}
				inputmode="decimal"
				hint="Aviso al llegar a esta cantidad"
			/>
		</div>

		<MoneyInput
			label="Coste por unidad"
			name="unitCost"
			bind:value={unitCost}
			hint="Sirve para valorar el stock"
		/>

		<Input label="Código de barras" name="barcode" bind:value={barcode} placeholder="Opcional" />

		<Input
			label="Nota de almacenamiento"
			name="storageNote"
			bind:value={storageNote}
			placeholder="Nevera, congelador, estantería…"
		/>

		{#if isEdit}
			<label class="flex items-center gap-2 text-sm text-chocolate-800">
				<input
					type="checkbox"
					name="active"
					bind:checked={active}
					class="h-5 w-5 rounded border-cream-300 text-brand-600 focus:ring-2 focus:ring-brand-600/30"
				/>
				Activo
			</label>
		{:else}
			<!-- New ingredients are always active; the hidden field keeps the
			     action's parser the same for both modes. -->
			<input type="hidden" name="active" value="on" />
		{/if}
	</Card>

	<div class="flex gap-2">
		<!-- The parent passes an already-resolved route. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={cancelHref}
			class="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900 transition-colors hover:bg-chocolate-200 dark:bg-cream-200 dark:hover:bg-cream-300"
		>
			Cancelar
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
		<div class="flex-[2]">
			<Button type="submit" loading={busy} fullWidth>{submitLabel}</Button>
		</div>
	</div>
</form>
