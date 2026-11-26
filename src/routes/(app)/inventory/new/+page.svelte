<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import IngredientForm from '#lib/components/inventory/ingredient-form.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Nuevo ingrediente · Tartas Paola</title>
</svelte:head>

<TopBar title="Nuevo ingrediente" />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28">
	<a
		href={resolve('inventory')}
		class="mb-4 -ml-2 inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
	>
		<Icon name="arrow-left" class="size-4" />
		<span>Stock</span>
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
