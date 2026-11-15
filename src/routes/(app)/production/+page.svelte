<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
</script>

<svelte:head>
	<title>Producción · Pastelería Manager</title>
</svelte:head>

<TopBar title="Producción" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<EmptyState description="Órdenes de producción por receta, con pasos y asignación de personal.">
		Sin producción planificada
	</EmptyState>
</main>
