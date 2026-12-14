<script lang="ts">
	/**
	 * Sync status, readable at a glance and one tap from a retry.
	 *
	 * Five states, each with its own icon AND color AND text, so none relies
	 * on color alone: offline, syncing, error, pending changes, up to date.
	 * The count badge shows how many writes still wait for the server. On a
	 * phone only the icon shows; the label appears from `sm` up and is always
	 * in the accessible name.
	 */
	import Icon, { type IconName } from '#lib/components/ui/icon.svelte';
	import { sync } from '#lib/stores/sync.svelte.js';

	type State = 'offline' | 'syncing' | 'error' | 'pending' | 'ok';

	const state = $derived<State>(
		!sync.online
			? 'offline'
			: sync.status === 'syncing'
				? 'syncing'
				: sync.lastError
					? 'error'
					: sync.pendingWrites > 0
						? 'pending'
						: 'ok'
	);

	const pendingText = $derived(
		sync.pendingWrites === 1 ? '1 cambio pendiente' : `${sync.pendingWrites} cambios pendientes`
	);

	const view = $derived.by((): { icon: IconName; label: string; tone: string } => {
		switch (state) {
			case 'offline':
				return {
					icon: 'cloud-off',
					label: 'Sin conexión',
					tone: 'text-status-warn bg-status-warn/12 ring-status-warn/30'
				};
			case 'syncing':
				return {
					icon: 'sync',
					label: 'Sincronizando…',
					tone: 'text-brand-700 bg-brand-500/10 ring-brand-500/25 dark:text-brand-300'
				};
			case 'error':
				return {
					icon: 'cloud-alert',
					label: 'Error al sincronizar',
					tone: 'text-status-danger bg-status-danger/12 ring-status-danger/30'
				};
			case 'pending':
				return {
					icon: 'cloud-up',
					label: pendingText,
					tone: 'text-status-warn bg-status-warn/12 ring-status-warn/30'
				};
			case 'ok':
				return {
					icon: 'cloud-check',
					label: 'Sincronizado',
					tone: 'text-status-ok bg-status-ok/10 ring-status-ok/25'
				};
		}
	});

	const lastSyncTime = $derived(
		sync.lastSyncAt
			? new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(
					new Date(sync.lastSyncAt)
				)
			: null
	);

	const accessibleName = $derived.by(() => {
		const parts = [view.label];
		if (state === 'error' && sync.lastDetail) parts.push(sync.lastDetail);
		if (state === 'offline' && sync.pendingWrites > 0)
			parts.push(`${pendingText}, se enviarán al recuperar la conexión`);
		if (lastSyncTime) parts.push(`última sincronización a las ${lastSyncTime}`);
		if (state !== 'offline' && state !== 'syncing') parts.push('pulsa para sincronizar ahora');
		return parts.join('. ');
	});

	const disabled = $derived(state === 'offline' || state === 'syncing');
</script>

<button
	type="button"
	onclick={() => {
		if (!disabled) void sync.retry();
	}}
	aria-disabled={disabled}
	aria-label={accessibleName}
	title={accessibleName}
	class="sync-indicator relative inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-semibold ring-1 transition-[background-color,color,box-shadow,transform]
	       duration-[--duration-base] ring-inset
	       active:scale-95 aria-disabled:cursor-default aria-disabled:active:scale-100 sm:w-auto sm:px-3.5
	       {view.tone}"
>
	{#key state}
		<span class="sync-indicator-icon inline-flex {state === 'syncing' ? 'is-spinning' : ''}">
			<Icon name={view.icon} class="size-[22px] sm:size-5" />
		</span>
	{/key}
	<span class="hidden max-w-40 truncate sm:inline">{view.label}</span>

	{#if sync.pendingWrites > 0}
		<!-- In the pending state the label already says the count from `sm` up. -->
		<span
			class="{state === 'pending'
				? 'sm:hidden'
				: ''} absolute -top-0.5 -right-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-status-warn px-1 text-[10px] leading-none font-bold text-white tabular-nums ring-2 ring-[var(--color-cream-50)] sm:static sm:ring-0"
			aria-hidden="true"
		>
			{sync.pendingWrites > 99 ? '99+' : sync.pendingWrites}
		</span>
	{/if}
</button>

<!-- Announces state changes politely; the button's name alone is not re-read. -->
<span class="sr-only" role="status" aria-live="polite">{view.label}</span>
