<script lang="ts">
	/**
	 * Floating Liquid Glass bottom dock.
	 *
	 * The destinations a person actually needs while working, kept to one
	 * thumb-reachable capsule. Touch targets are 44px+; active state is
	 * signalled by a frosted glass pill, duotone icon fill, color AND weight.
	 */
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Icon, { type IconName } from '#lib/components/ui/icon.svelte';

	type NavItem = {
		href: 'dashboard' | 'orders' | 'inventory' | 'calendar';
		label: string;
		icon: IconName;
		match: (pathname: string) => boolean;
	};

	const items: NavItem[] = [
		{
			href: 'dashboard',
			label: 'Inicio',
			icon: 'home',
			match: (pathname: string) => pathname.startsWith('/dashboard')
		},
		{
			href: 'orders',
			label: 'Pedidos',
			icon: 'orders',
			match: (pathname: string) => pathname.startsWith('/orders')
		},
		{
			href: 'inventory',
			label: 'Stock',
			icon: 'inventory',
			match: (pathname: string) => pathname.startsWith('/inventory')
		},
		{
			href: 'calendar',
			label: 'Calendario',
			icon: 'calendar',
			match: (pathname: string) => pathname.startsWith('/calendar')
		}
	];

	const currentPath = $derived(page.url.pathname);
</script>

<div
	class="pointer-events-none fixed inset-x-0 bottom-0 z-40"
	style="padding-bottom: max(0.65rem, var(--safe-area-bottom)); padding-left: max(0.75rem, var(--safe-area-left)); padding-right: max(0.75rem, var(--safe-area-right))"
>
	<nav
		aria-label="Navegación principal"
		class="liquid-glass-dock pointer-events-auto mx-auto max-w-lg rounded-[28px] p-1.5"
	>
		<ul class="relative z-10 grid grid-cols-4 gap-1">
			{#each items as item (item.href)}
				{@const active = item.match(currentPath)}
				<li>
					<a
						href={resolve(item.href)}
						aria-current={active ? 'page' : undefined}
						class="group relative flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-[22px]
						       text-[11px] tracking-tight transition-all duration-[--duration-base]
						       active:scale-95
						       {active
							? 'liquid-glass-pill-active text-brand-700 dark:text-brand-300'
							: 'text-chocolate-600 hover:bg-chocolate-900/5 hover:text-chocolate-900 dark:text-chocolate-500 dark:hover:bg-white/6 dark:hover:text-chocolate-800'}"
					>
						<span
							class="transition-transform duration-[--duration-base] {active
								? '-translate-y-0.5 scale-105'
								: 'opacity-80 group-hover:opacity-100'}"
						>
							<Icon name={item.icon} filled={active} class="size-[21px]" />
						</span>
						<span class={active ? 'font-semibold' : 'font-medium'}>{item.label}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</div>
