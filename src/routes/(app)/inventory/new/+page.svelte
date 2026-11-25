<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import IngredientForm from '#lib/components/inventory/ingredient-form.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Nuevo ingrediente · Tartas Paola</title>
</svelte:head>

<TopBar title="Nuevo ingrediente" />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	<a
		href={resolve('inventory')}
		class="mb-4 -ml-2 inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium text-chocolate-600 hover:bg-chocolate-100"
	>
		← Stock
	</a>

	<p class="mb-4 text-sm text-chocolate-500">
		Se contará en la unidad que elijas. El stock mínimo solo avisa; nunca bloquea una venta.
	</p>

	<IngredientForm
		mode="create"
		action="?/save"
		submitLabel="Crear ingrediente"
		cancelHref={resolve('inventory')}
		formError={form?.error ?? null}
	/>
</main>
