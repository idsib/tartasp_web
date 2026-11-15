<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import { afterNavigate } from '$app/navigation';
	// Relative path on purpose: `#lib/*` maps to `src/lib/*`, and the
	// stylesheet lives in `src/`, so the alias does not reach it. Assets that
	// ARE under src/lib (like favicon.svg) keep using the alias.
	import '../app.css';
	import { sync } from '#lib/stores/sync.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Starts the online/offline listeners and the outbox flush on focus.
	$effect(() => {
		sync.start();
	});

	// Ask for a service worker update on every navigation so a redeploy reaches
	// the shop floor faster than the periodic poll would. Best effort: racing
	// the initial install can throw, which is harmless and must stay silent.
	afterNavigate(async () => {
		if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
		try {
			const registration = await navigator.serviceWorker.getRegistration();
			await registration?.update();
		} catch {
			// The service worker will be picked up on the next full navigation.
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
