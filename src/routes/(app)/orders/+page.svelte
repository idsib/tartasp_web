<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
</script>

<svelte:head>
	<title>Pedidos · Pastelería Manager</title>
</svelte:head>

<TopBar title="Pedidos" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<EmptyState
		description="Se crearán pedidos desde aquí: cliente, fecha de entrega, líneas y cobros."
	>
		Todavía no hay pedidos
	</EmptyState>
</main>
