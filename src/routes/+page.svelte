<script lang="ts">
	import { formatMoney } from '#lib/core/money.js';
	import { resolve } from '$app/paths';

	// Phase 0 placeholder: the real dashboard queries are wired up in Phase 1.
	// Kept minimal and honest so the shell is visible without pretending.
	const todayTotal = $derived(formatMoney(0));
</script>

<svelte:head>
	<title>Pastelería Manager</title>
</svelte:head>

<main
	class="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
	style="padding-top: var(--safe-area-top); padding-bottom: var(--safe-area-bottom)"
>
	<div class="text-5xl" aria-hidden="true">🎂</div>
	<h1 class="text-2xl font-semibold text-chocolate-900">Pastelería Manager</h1>
	<p class="max-w-sm text-sm text-chocolate-500">
		Gestión de inventario, pedidos, producción y trabajadores.
	</p>
	<p class="text-xs text-chocolate-400">Ventas de hoy: {todayTotal}</p>
	<a
		href={resolve('login')}
		class="mt-2 rounded-lg bg-chocolate-900 px-6 py-3 text-sm font-medium text-cream-50 hover:bg-chocolate-800"
	>
		Iniciar sesión
	</a>
</main>
