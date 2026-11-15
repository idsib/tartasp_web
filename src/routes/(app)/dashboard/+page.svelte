<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import { formatMoney } from '#lib/core/money.js';
	import { relativeDayLabel, today } from '#lib/core/dates.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Placeholder figures: the real ones come from server queries that Phase 1
	// will wire up. Kept here so the layout is visible and honest.
	const KPI = [
		{ label: 'Pedidos de hoy', value: '0', tone: 'text-chocolate-900' },
		{ label: 'Pendiente de cobro', value: formatMoney(0), tone: 'text-chocolate-900' },
		{ label: 'Producción activa', value: '0', tone: 'text-chocolate-900' },
		{ label: 'Ingredientes bajo mínimo', value: '0', tone: 'text-status-warn' }
	] as const;

	const greeting = $derived(data.user.fullName);
	const todayLabel = $derived(relativeDayLabel(today()));
</script>

<svelte:head>
	<title>Inicio · Pastelería Manager</title>
</svelte:head>

<TopBar title="Inicio" />

<main class="mx-auto max-w-2xl px-4 py-4">
	<section class="mb-4">
		<h2 class="text-lg font-semibold text-chocolate-900">Hola, {greeting}</h2>
		<p class="text-sm text-chocolate-500 capitalize">{todayLabel}</p>
	</section>

	<section class="mb-4" aria-label="Resumen del día">
		<dl class="grid grid-cols-2 gap-3">
			{#each KPI as kpi (kpi.label)}
				<Card class="p-4">
					<dt class="text-xs font-medium text-chocolate-500">{kpi.label}</dt>
					<dd class="mt-1 text-xl font-semibold tabular-nums {kpi.tone}">{kpi.value}</dd>
				</Card>
			{/each}
		</dl>
	</section>

	<section aria-label="Actividad">
		<EmptyState description="Cuando haya datos verás aquí los pedidos y producción del día.">
			Sin actividad todavía
		</EmptyState>
	</section>
</main>
