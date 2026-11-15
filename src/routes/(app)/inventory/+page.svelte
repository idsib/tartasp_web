<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
</script>

<svelte:head>
	<title>Inventario · Pastelería Manager</title>
</svelte:head>

<TopBar title="Inventario" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<EmptyState description="Ingredientes, existencias por almacén y ajustes de stock.">
		Sin ingredientes dados de alta
	</EmptyState>
</main>
