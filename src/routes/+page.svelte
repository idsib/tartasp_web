<script lang="ts">
	import logo from '#lib/assets/logo.svg';
	import Icon from '#lib/components/ui/icon.svelte';
	import { formatMoney } from '#lib/core/money.js';
	import { theme } from '#lib/stores/theme.svelte.js';
	import { resolve } from '$app/paths';

	// Phase 0 placeholder: the real dashboard queries are wired up in Phase 1.
	// Kept minimal and honest so the shell is visible without pretending.
	const todayTotal = $derived(formatMoney(0));
	const themeLabel = $derived(
		theme.mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
	);
</script>

<svelte:head>
	<title>Tartas Paola</title>
</svelte:head>

<div class="relative flex min-h-dvh flex-col">
	<div class="flex justify-end px-4 pt-4" style="padding-top: max(1rem, var(--safe-area-top))">
		<button
			type="button"
			onclick={() => theme.toggle()}
			aria-label={themeLabel}
			title={themeLabel}
			class="inline-flex size-10 items-center justify-center rounded-full border border-cream-300/80 bg-white/75
			       text-chocolate-700 shadow-xs backdrop-blur-md transition-all hover:border-brand-300 hover:text-brand-600
			       active:scale-95 dark:border-white/10 dark:bg-cream-100/80 dark:hover:border-brand-400/40 dark:hover:text-brand-300"
		>
			<Icon name={theme.mode === 'dark' ? 'sun' : 'moon'} class="size-[18px]" />
		</button>
	</div>

	<main
		class="flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-8 text-center"
		style="padding-bottom: calc(var(--safe-area-bottom) + 2rem)"
	>
		<div class="surface-card flex size-24 items-center justify-center rounded-3xl p-3 sm:size-28">
			<img src={logo} alt="Tartas Paola" class="size-full object-contain" />
		</div>
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-chocolate-900">Tartas Paola</h1>
			<p class="mt-1.5 max-w-sm text-sm text-chocolate-500">
				Gestión de inventario, pedidos, producción y trabajadores.
			</p>
		</div>
		<p
			class="rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-chocolate-600 ring-1 ring-cream-300/70 dark:bg-cream-200/70 dark:ring-white/8"
		>
			Ventas de hoy: {todayTotal}
		</p>
		<a
			href={resolve('login')}
			class="mt-1 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-7 text-sm font-semibold text-white shadow-md shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:bg-brand-600 dark:hover:bg-brand-500"
		>
			<span>Iniciar sesión</span>
			<Icon name="arrow-right" class="size-4" />
		</a>
	</main>
</div>
