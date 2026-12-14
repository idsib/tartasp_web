<script lang="ts">
	/** Top bar: current section title + theme switch + connection state. */
	import { resolve } from '$app/paths';
	import logo from '#lib/assets/logo.svg';
	import Icon from '#lib/components/ui/icon.svelte';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { theme } from '#lib/stores/theme.svelte.js';

	let {
		title,
		actions
	}: {
		title: string;
		actions?: 'placeholder';
	} = $props();

	const connectionLabel = $derived(
		sync.online
			? sync.status === 'syncing'
				? 'Sincronizando…'
				: sync.lastError
					? sync.lastError
					: 'Conectado'
			: 'Sin conexión'
	);

	const connectionTone = $derived(
		!sync.online
			? 'bg-status-warn/14 text-status-warn ring-status-warn/25'
			: sync.lastError
				? 'bg-status-danger/14 text-status-danger ring-status-danger/25'
				: 'bg-status-ok/14 text-status-ok ring-status-ok/25'
	);

	const connectionIcon = $derived(
		!sync.online ? 'wifi-off' : sync.status === 'syncing' ? 'sync' : 'wifi'
	);

	const themeLabel = $derived(
		theme.mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
	);
</script>

<header class="liquid-glass-header sticky top-0 z-30" style="padding-top: var(--safe-area-top)">
	<div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
		<div class="flex min-w-0 items-center gap-2.5">
			<div
				class="flex size-9 shrink-0 items-center justify-center rounded-xl border border-cream-300/70 bg-white/85 p-1 shadow-xs dark:border-white/10 dark:bg-cream-200/80"
			>
				<img src={logo} alt="Tartas Paola" class="size-full object-contain" />
			</div>
			<h1 class="truncate text-base font-semibold tracking-tight text-chocolate-900">{title}</h1>
		</div>

		<div class="flex items-center gap-2">
			<button
				type="button"
				onclick={() => void sync.retry()}
				disabled={!sync.online || sync.status === 'syncing'}
				aria-label={sync.online
					? sync.status === 'syncing'
						? 'Sincronizando'
						: connectionLabel + '. Sincronizar ahora'
					: 'Sin conexión'}
				title={sync.online ? 'Sincronizar ahora' : 'Sin conexión'}
				class="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-opacity ring-inset hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100 {connectionTone}"
			>
				<Icon
					name={connectionIcon}
					class="size-3.5 shrink-0 {sync.online && sync.status === 'syncing' ? 'animate-spin' : ''}"
				/>
				<span class="hidden sm:inline">{connectionLabel}</span>
			</button>

			<button
				type="button"
				class="inline-flex size-11 items-center justify-center rounded-full border border-cream-300/75 bg-white/65
				       text-chocolate-700 shadow-xs transition-all duration-[--duration-fast]
				       hover:border-brand-300 hover:bg-white hover:text-brand-600 focus-visible:outline-2
				       focus-visible:outline-offset-2 focus-visible:outline-brand-600 active:scale-95
				       dark:border-white/10 dark:bg-white/6 dark:text-chocolate-700
				       dark:hover:border-brand-400/40 dark:hover:bg-white/12 dark:hover:text-brand-300"
				onclick={() => theme.toggle()}
				aria-label={themeLabel}
				title={themeLabel}
			>
				<Icon name={theme.mode === 'dark' ? 'sun' : 'moon'} class="size-[18px]" />
			</button>

			<form method="POST" action={resolve('/logout')}>
				<button
					type="submit"
					class="inline-flex size-11 items-center justify-center rounded-full border border-cream-300/75 bg-white/65
					       text-chocolate-700 shadow-xs transition-all duration-[--duration-fast]
					       hover:border-status-danger/40 hover:bg-status-danger/10 hover:text-status-danger
					       focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-status-danger
					       active:scale-95 dark:border-white/10 dark:bg-white/6 dark:text-chocolate-700
					       dark:hover:border-status-danger/40 dark:hover:bg-status-danger/15 dark:hover:text-status-danger"
					aria-label="Cerrar sesión"
					title="Cerrar sesión"
				>
					<Icon name="logout" class="size-[18px]" />
				</button>
			</form>

			{#if actions}
				<button
					type="button"
					class="inline-flex size-11 items-center justify-center rounded-full text-chocolate-600 transition-colors duration-[--duration-fast] hover:bg-chocolate-100 dark:hover:bg-white/10"
					aria-label="Más opciones"
				>
					<Icon name="more" class="size-5" />
				</button>
			{/if}
		</div>
	</div>
</header>
