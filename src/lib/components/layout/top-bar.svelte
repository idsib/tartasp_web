<script lang="ts">
	/**
	 * Top bar: where am I, how do I go back, is my data safe.
	 *
	 * - Section pages show the logo; sub-pages (a pedido, una factura…) show a
	 *   back button instead, so returning never depends on the browser.
	 * - The sync indicator is the only status shown in the bar.
	 * - Theme and sign-out live in the account menu: rarely used, and
	 *   sign-out out of reach of a stray tap next to the sync button.
	 */
	import { resolve } from '$app/paths';
	import logo from '#lib/assets/logo.svg';
	import Icon from '#lib/components/ui/icon.svelte';
	import SyncIndicator from '#lib/components/layout/sync-indicator.svelte';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { theme } from '#lib/stores/theme.svelte.js';

	let {
		title,
		subtitle,
		back
	}: {
		title: string;
		/** Small line under the title, e.g. the section a detail page belongs to. */
		subtitle?: string;
		/** Resolved href of the parent page; shows a back button when set. */
		back?: string;
	} = $props();

	let menuOpen = $state(false);
	let menuClosing = $state(false);
	let menuRoot: HTMLElement | null = $state(null);
	let closeTimer: number | undefined;

	const lastSyncLabel = $derived(
		sync.lastSyncAt
			? `Última sincronización: ${new Intl.DateTimeFormat('es-ES', {
					hour: '2-digit',
					minute: '2-digit'
				}).format(new Date(sync.lastSyncAt))}`
			: 'Aún no se ha sincronizado en esta sesión'
	);

	function closeMenu() {
		if (!menuOpen || menuClosing) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			menuOpen = false;
			return;
		}
		menuClosing = true;
		closeTimer = window.setTimeout(() => {
			menuOpen = false;
			menuClosing = false;
			closeTimer = undefined;
		}, 220);
	}

	function closeOnOutside(event: PointerEvent) {
		if (menuOpen && menuRoot && !menuRoot.contains(event.target as Node)) closeMenu();
	}

	async function signOut(event: SubmitEvent) {
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;

		// The local cache belongs to the signed-in person, not to the device.
		// Remove it before the session ends so the next user cannot read it.
		try {
			const { db } = await import('#lib/client/db/db.js');
			await db.delete();
			localStorage.removeItem('tartaspaola.invoiceSettings');
		} catch (error) {
			console.error('No se pudo borrar la copia local antes de salir', error);
		} finally {
			form.submit();
		}
	}
</script>

<svelte:window
	onpointerdown={closeOnOutside}
	onkeydown={(event) => {
		if (event.key === 'Escape') closeMenu();
	}}
/>

<header class="liquid-glass-header sticky top-0 z-30" style="padding-top: var(--safe-area-top)">
	<div
		class="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4"
		style="padding-left: max(0.75rem, var(--safe-area-left)); padding-right: max(0.75rem, var(--safe-area-right))"
	>
		<div class="flex min-w-[180px] flex-1 items-center gap-2 sm:gap-2.5">
			{#if back}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve() -->
				<a href={back} class="header-icon-button" aria-label="Volver" title="Volver">
					<Icon name="chevron-left" class="size-[22px]" />
				</a>
			{:else}
				<a
					href={resolve('dashboard')}
					class="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white p-1 shadow-[0_1px_2px_rgba(30,23,25,0.08),inset_0_0_0_1px_rgba(30,23,25,0.06)] dark:bg-cream-200"
					aria-label="Tartas Paola, ir a inicio"
				>
					<img src={logo} alt="" class="size-full object-contain" />
				</a>
			{/if}
			<div class="min-w-0 flex-1">
				<h1
					class="font-sans text-base leading-snug font-semibold tracking-tight break-words text-chocolate-900 sm:text-[17px]"
				>
					{title}
				</h1>
				{#if subtitle}
					<p class="text-xs leading-tight break-words text-chocolate-500">{subtitle}</p>
				{/if}
			</div>
		</div>

		<div class="flex shrink-0 items-center gap-1 sm:gap-1.5">
			<SyncIndicator />

			<div class="relative" bind:this={menuRoot}>
				<button
					type="button"
					class="header-icon-button"
					aria-label="Menú de la cuenta"
					aria-haspopup="menu"
					aria-expanded={menuOpen}
					onclick={() => {
						if (menuOpen) closeMenu();
						else {
							window.clearTimeout(closeTimer);
							closeTimer = undefined;
							menuClosing = false;
							menuOpen = true;
						}
					}}
				>
					<Icon name="user" class="size-[22px]" />
				</button>

				{#if menuOpen}
					<div class="header-menu" class:closing={menuClosing} role="menu" aria-label="Cuenta">
						<button
							type="button"
							role="menuitem"
							class="header-menu-item"
							onclick={() => {
								theme.toggle();
								closeMenu();
							}}
						>
							<Icon name={theme.mode === 'dark' ? 'sun' : 'moon'} class="size-5" />
							<span class="flex-1 text-left">
								{theme.mode === 'dark' ? 'Modo claro' : 'Modo oscuro'}
							</span>
						</button>

						<div class="px-3 py-2 text-xs text-chocolate-500">
							<p>{lastSyncLabel}</p>
							{#if sync.lastDetail}
								<p class="mt-1 text-status-danger">{sync.lastDetail}</p>
							{/if}
						</div>

						<div class="my-1 h-px bg-chocolate-900/8 dark:bg-white/8"></div>

						<form method="POST" action={resolve('/logout')} onsubmit={signOut}>
							<button type="submit" role="menuitem" class="header-menu-item text-status-danger">
								<Icon name="logout" class="size-5" />
								<span class="flex-1 text-left">Cerrar sesión</span>
							</button>
						</form>
					</div>
				{/if}
			</div>
		</div>
	</div>
</header>
