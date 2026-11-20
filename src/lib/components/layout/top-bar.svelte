<script lang="ts">
	/** Top bar: current section title + connection state. */
	import logo from '#lib/assets/logo.png';
	import { sync } from '#lib/stores/sync.svelte.js';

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
			? 'bg-status-warn/15 text-status-warn'
			: sync.lastError
				? 'bg-status-danger/15 text-status-danger'
				: 'bg-status-ok/15 text-status-ok'
	);
</script>

<header
	class="sticky top-0 z-30 border-b border-cream-300/60 bg-white/55 shadow-[0_8px_30px_-18px_rgba(28,24,25,0.35)] backdrop-blur-2xl backdrop-saturate-150 supports-[backdrop-filter]:bg-white/80"
	style="padding-top: var(--safe-area-top)"
>
	<div class="flex h-14 items-center justify-between gap-3 px-4">
		<div class="flex min-w-0 items-center gap-2.5">
			<img src={logo} alt="Tartas Paola" class="size-8 shrink-0" />
			<h1 class="truncate text-base font-semibold text-chocolate-900">{title}</h1>
		</div>

		<div class="flex items-center gap-2">
			<span
				class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium {connectionTone}"
			>
				<span
					class="size-1.5 rounded-full {sync.online
						? sync.status === 'syncing'
							? 'animate-pulse bg-current'
							: 'bg-current'
						: 'bg-current'}"
					aria-hidden="true"
				></span>
				{connectionLabel}
			</span>

			{#if actions}
				<button
					type="button"
					class="hover:bg-chocolate-100 size-11 rounded-lg text-chocolate-600"
					aria-label="Más opciones"
				>
					⋮
				</button>
			{/if}
		</div>
	</div>
</header>
