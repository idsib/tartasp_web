<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/icon.svelte';
</script>

<svelte:head>
	<title>{page.status} · Tartas Paola</title>
</svelte:head>

<main
	class="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
	style="padding-top: var(--safe-area-top); padding-bottom: var(--safe-area-bottom)"
>
	<p class="text-6xl font-bold tracking-tight text-chocolate-800" aria-hidden="true">
		{page.status}
	</p>
	<h1 class="text-lg font-medium text-chocolate-900">
		{page.error?.message ?? 'Algo salió mal'}
	</h1>
	<a
		href={resolve('')}
		class="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
	>
		<Icon name="arrow-left" class="size-4" />
		<span>Volver al inicio</span>
	</a>
</main>
