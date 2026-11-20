<script lang="ts">
	import logo from '#lib/assets/logo.svg';
	import { formatMoney } from '#lib/core/money.js';
	import { resolve } from '$app/paths';

	// Phase 0 placeholder: the real dashboard queries are wired up in Phase 1.
	// Kept minimal and honest so the shell is visible without pretending.
	const todayTotal = $derived(formatMoney(0));
</script>

<svelte:head>
	<title>Tartas Paola</title>
</svelte:head>

<main
	class="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
	style="padding-top: var(--safe-area-top); padding-bottom: var(--safe-area-bottom)"
>
	<img src={logo} alt="Tartas Paola" class="h-20 w-20 sm:h-28 sm:w-28" />
	<h1 class="text-2xl font-semibold text-chocolate-900">Tartas Paola</h1>
	<p class="max-w-sm text-sm text-chocolate-500">
		Gestión de inventario, pedidos, producción y trabajadores.
	</p>
	<p class="text-xs text-chocolate-400">Ventas de hoy: {todayTotal}</p>
	<a
		href={resolve('login')}
		class="mt-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-medium text-white hover:bg-brand-700"
	>
		Iniciar sesión
	</a>
</main>
