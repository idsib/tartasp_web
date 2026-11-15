<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>{page.status} · Pastelería Manager</title>
</svelte:head>

<main
	class="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
	style="padding-top: var(--safe-area-top); padding-bottom: var(--safe-area-bottom)"
>
	<p class="text-6xl font-semibold text-chocolate-800" aria-hidden="true">{page.status}</p>
	<h1 class="text-lg font-medium text-chocolate-900">
		{page.error?.message ?? 'Algo salió mal'}
	</h1>
	<a href={resolve('')} class="text-sm text-chocolate-600 underline hover:text-chocolate-900">
		Volver al inicio
	</a>
</main>
