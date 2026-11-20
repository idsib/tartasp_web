<script lang="ts">
	/**
	 * Bottom navigation.
	 *
	 * The five destinations a person actually needs while working, kept to one
	 * thumb-reachable row. Touch targets are 44px+; active state is signalled
	 * by color AND weight (never by color alone).
	 */
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	/**
	 * `href` is a pathname WITHOUT the leading slash, because `resolve()` takes
	 * pathnames that way and needs literal types to validate against the
	 * generated route table. `as const` provides exactly that.
	 */
	const items = [
		{
			href: 'dashboard',
			label: 'Inicio',
			icon: '🏠',
			match: (pathname: string) => pathname.startsWith('/dashboard')
		},
		{
			href: 'orders',
			label: 'Pedidos',
			icon: '📋',
			match: (pathname: string) => pathname.startsWith('/orders')
		},
		{
			href: 'inventory',
			label: 'Stock',
			icon: '📦',
			match: (pathname: string) => pathname.startsWith('/inventory')
		},
		{
			href: 'production',
			label: 'Producción',
			icon: '🎂',
			match: (pathname: string) => pathname.startsWith('/production')
		},
		{
			href: 'workers',
			label: 'Equipo',
			icon: '👥',
			match: (pathname: string) => pathname.startsWith('/workers')
		}
	] as const;

	const currentPath = $derived(page.url.pathname);
</script>

<nav
	aria-label="Navegación principal"
	class="fixed inset-x-0 bottom-0 z-40 border-t border-cream-300/60 bg-white/55 backdrop-blur-2xl backdrop-saturate-150 supports-[backdrop-filter]:bg-white/80"
	style="padding-bottom: var(--safe-area-bottom); padding-left: var(--safe-area-left); padding-right: var(--safe-area-right)"
>
	<ul class="mx-auto flex max-w-2xl">
		{#each items as item (item.href)}
			{@const active = item.match(currentPath)}
			<li class="flex-1">
				<a
					href={resolve(item.href)}
					aria-current={active ? 'page' : undefined}
					class="flex h-14 flex-col items-center justify-center gap-0.5
					       text-[11px] transition-colors duration-[--duration-fast]
					       {active ? 'text-chocolate-900' : 'text-chocolate-500 hover:text-chocolate-700'}"
				>
					<span class="text-lg leading-none {active ? '' : 'opacity-60'}" aria-hidden="true">
						{item.icon}
					</span>
					<span class={active ? 'font-semibold' : 'font-medium'}>{item.label}</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>
