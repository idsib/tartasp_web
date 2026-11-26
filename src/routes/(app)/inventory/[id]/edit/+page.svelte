<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import IngredientForm from '#lib/components/inventory/ingredient-form.svelte';
	import { watchInventoryDetail, type IngredientRow } from '#lib/client/inventory/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import type { PageProps } from './$types';

	/**
	 * Edit an ingredient.
	 *
	 * Values come from the local cache so the form opens instantly. Saving is a
	 * server action: renaming or changing the unit is deliberate and benefits
	 * from a single authoritative check.
	 */

	let { form }: PageProps = $props();

	const ingredientId = $derived(page.params.id ?? '');
	let ingredient = $state<IngredientRow | null>(null);
	let loaded = $state(false);

	$effect(() => {
		const id = ingredientId;
		if (!id) return;

		const subscription = watchInventoryDetail(id).subscribe({
			next: (value) => {
				ingredient = value.ingredient;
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

	const initial = $derived.by(() => {
		if (!ingredient) return null;
		return {
			name: ingredient.name,
			unit: ingredient.unit,
			minStock: ingredient.min_stock,
			unitCost: ingredient.unit_cost,
			barcode: ingredient.barcode ?? '',
			storageNote: ingredient.storage_note ?? '',
			active: ingredient.active
		};
	});
</script>

<svelte:head>
	<title>Editar ingrediente · Tartas Paola</title>
</svelte:head>

<TopBar title="Editar ingrediente" />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28">
	<a
		href={ingredient
			? resolve('/(app)/inventory/[id]', { id: ingredient.id })
			: resolve('inventory')}
		class="mb-4 -ml-2 inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
	>
		<Icon name="arrow-left" class="size-4" />
		<span>{ingredient ? ingredient.name : 'Stock'}</span>
	</a>

	{#if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando ingrediente…</p>
	{:else if !ingredient || !initial}
		<div class="py-8 text-center">
			<p class="text-sm font-medium text-chocolate-700">
				Este ingrediente todavía no está en este dispositivo.
			</p>
			<p class="mt-1 text-xs text-chocolate-500">
				Espera a que termine la sincronización y vuelve a intentarlo.
			</p>
			<a
				href={resolve('inventory')}
				class="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900"
			>
				Volver a stock
			</a>
		</div>
	{:else}
		<p class="mb-4 text-sm text-chocolate-500">
			Desactivar un ingrediente lo retira del catálogo sin borrar su historial de movimientos.
		</p>

		<IngredientForm
			mode="edit"
			action="?/save"
			submitLabel="Guardar cambios"
			cancelHref={resolve('/(app)/inventory/[id]', { id: ingredient.id })}
			{initial}
			formError={form?.error ?? null}
		/>
	{/if}
</main>
