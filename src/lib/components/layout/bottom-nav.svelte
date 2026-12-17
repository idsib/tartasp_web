<script module lang="ts">
	import type { IconName } from '#lib/components/ui/icon.svelte';

	type NavItem = {
		href: 'dashboard' | 'orders' | 'expenses' | 'calendar';
		label: string;
		icon: IconName;
		match: (pathname: string) => boolean;
	};

	export const items: NavItem[] = [
		{
			href: 'dashboard',
			label: 'Inicio',
			icon: 'home',
			match: (pathname) => pathname.startsWith('/dashboard')
		},
		{
			href: 'orders',
			label: 'Pedidos',
			icon: 'orders',
			// Invoices are opened from Pedidos, so they keep that tab lit.
			match: (pathname) => pathname.startsWith('/orders') || pathname.startsWith('/invoices')
		},
		{
			href: 'expenses',
			label: 'Gastos',
			icon: 'expenses',
			match: (pathname) => pathname.startsWith('/expenses')
		},
		{
			href: 'calendar',
			label: 'Calendario',
			icon: 'calendar',
			match: (pathname) => pathname.startsWith('/calendar')
		}
	];
</script>

<script lang="ts">
	/**
	 * Floating Liquid Glass tab bar.
	 *
	 * One thumb-reachable capsule of frosted glass with a specular rim. The
	 * active tab sits under a glass "lens" that slides between tabs on a
	 * spring and stretches while it travels, so the eye follows the move
	 * instead of seeing a jump. The bar lives in the app layout and is never
	 * re-mounted on navigation, which is what lets the lens animate.
	 *
	 * Touch targets are the full quarter of the bar (60px tall), the active
	 * state is carried by the lens, icon fill, color and weight together, and
	 * every animation is dropped under `prefers-reduced-motion`.
	 */
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/icon.svelte';

	let { progress = 0 }: { progress?: number } = $props();

	const activeIndex = $derived(items.findIndex((item) => item.match(page.url.pathname)));

	// Last tab that was active, so the lens stays put (and fades) on pages
	// that belong to no tab instead of flying back to the first one.
	let lensIndex = $state(0);
	$effect(() => {
		if (activeIndex >= 0) lensIndex = activeIndex;
	});

	// The tab under the finger, lit immediately on touch so the bar answers
	// before the next page has loaded.
	let pressedIndex = $state<number | null>(null);
</script>

<div
	class="pointer-events-none fixed inset-x-0 bottom-0 z-40"
	style="padding-bottom: max(0.75rem, var(--safe-area-bottom)); padding-left: max(0.75rem, var(--safe-area-left)); padding-right: max(0.75rem, var(--safe-area-right))"
>
	<nav
		aria-label="Navegación principal"
		class="liquid-glass-dock pointer-events-auto mx-auto max-w-md"
	>
		<div class="liquid-glass-sheen" aria-hidden="true"></div>

		<ul
			class="relative grid grid-cols-4"
			class:tracking={progress !== 0}
			style="--lens-index: {lensIndex + progress}"
		>
			<li
				class="liquid-glass-lens-track"
				aria-hidden="true"
				style="opacity: {activeIndex >= 0 ? 1 : 0}"
			>
				{#key lensIndex}
					<span class="liquid-glass-lens"></span>
				{/key}
			</li>

			{#each items as item, index (item.href)}
				{@const active = index === activeIndex}
				<li class="relative z-10">
					<a
						href={resolve(item.href)}
						aria-current={active ? 'page' : undefined}
						data-pressed={pressedIndex === index ? '' : undefined}
						onpointerdown={() => (pressedIndex = index)}
						onpointerup={() => (pressedIndex = null)}
						onpointerleave={() => (pressedIndex = null)}
						onpointercancel={() => (pressedIndex = null)}
						class="liquid-glass-tab group flex h-16 flex-col items-center justify-center gap-[3px] rounded-full
						       text-xs leading-none tracking-tight select-none
						       {active
							? 'font-semibold text-brand-700 dark:text-brand-300'
							: 'font-medium text-chocolate-700 hover:text-chocolate-900 dark:text-chocolate-600 dark:hover:text-chocolate-900'}"
					>
						{#key active}
							<span class="liquid-glass-icon {active ? 'is-active' : ''}">
								<Icon name={item.icon} filled={active} class="size-6" />
							</span>
						{/key}
						<span class="max-w-full truncate">{item.label}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</div>
