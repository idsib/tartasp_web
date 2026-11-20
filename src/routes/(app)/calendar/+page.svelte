<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
</script>

<svelte:head>
	<title>Calendario · Tartas Paola</title>
</svelte:head>

<TopBar title="Calendario" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<EmptyState description="Planificación de producción y entregas por día.">
		Sin eventos planificados
	</EmptyState>
</main>
