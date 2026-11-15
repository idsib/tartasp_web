<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
</script>

<svelte:head>
	<title>Equipo · Pastelería Manager</title>
</svelte:head>

<TopBar title="Equipo" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<EmptyState description="Personal, jornadas, ausencias y nóminas.">
		Sin personal dado de alta
	</EmptyState>
</main>
