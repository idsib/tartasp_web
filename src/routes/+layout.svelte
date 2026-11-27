<script lang="ts">
	import logo from '#lib/assets/logo.svg';
	import { afterNavigate } from '$app/navigation';
	// Relative path on purpose: `#lib/*` maps to `src/lib/*`, and the
	// stylesheet lives in `src/`, so the alias does not reach it. Assets that
	// ARE under src/lib (like the logo) keep using the alias.
	import '../app.css';
	import { sync } from '#lib/stores/sync.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Starts the online/offline listeners and the outbox flush on focus.
	$effect(() => {
		sync.start();
	});

	// Ask for a service worker update on navigation so a redeploy reaches the
	// shop floor faster than the periodic poll would. Throttled: updating on
	// every tap would add a network request to each screen change. Best effort:
	// racing the initial install can throw, which is harmless and stays silent.
	let lastServiceWorkerCheck = 0;
	afterNavigate(async () => {
		if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
		const now = Date.now();
		if (now - lastServiceWorkerCheck < 5 * 60_000) return;
		lastServiceWorkerCheck = now;
		try {
			const registration = await navigator.serviceWorker.getRegistration();
			await registration?.update();
		} catch {
			// The service worker will be picked up on the next full navigation.
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={logo} />
</svelte:head>

{@render children()}
