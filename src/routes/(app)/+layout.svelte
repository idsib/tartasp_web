<script lang="ts">
	import { goto, afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import BottomNav, { items } from '#lib/components/layout/bottom-nav.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	let start: Touch | undefined;
	let offset = $state(0);
	let width = $state(1);
	let container: HTMLDivElement;
	let pending = false;
	const index = $derived(items.findIndex((item) => resolve(item.href) === page.url.pathname));

	function reset() {
		start = undefined;
		offset = 0;
	}

	afterNavigate(reset);

	function begin(event: TouchEvent) {
		reset();
		const target = event.target;
		const finger = event.touches[0];
		if (
			!finger ||
			pending ||
			index < 0 ||
			event.touches.length !== 1 ||
			!(target instanceof Element)
		)
			return;
		if (finger.clientX < 24 || finger.clientX > width - 24) return;
		if (
			target.closest(
				'form, button, input, select, textarea, dialog, header, [data-swipe-locked], [contenteditable], .overflow-x-auto'
			)
		)
			return;
		start = finger;
	}

	function move(event: TouchEvent) {
		if (!start) return;
		const finger = event.touches[0];
		if (!finger || event.touches.length !== 1) return reset();
		const dx = finger.clientX - start.clientX;
		const dy = finger.clientY - start.clientY;
		if (!offset && Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) return reset();
		if (!offset && Math.abs(dx) < 10) return;
		offset = items[index - Math.sign(dx)] ? dx : 0;
	}

	async function finish() {
		if (!start) return;
		const distance = offset;
		const target = items[index - Math.sign(distance)];
		start = undefined;
		if (!target || Math.abs(distance) < Math.min(width * 0.2, 80)) return reset();
		pending = true;
		try {
			await goto(resolve(target.href));
			if (
				page.url.pathname === resolve(target.href) &&
				!matchMedia('(prefers-reduced-motion: reduce)').matches
			) {
				container.animate(
					[{ transform: `translateX(${-Math.sign(distance) * 20}%)` }, { transform: 'none' }],
					{ duration: 200, easing: 'ease-out' }
				);
			}
		} finally {
			pending = false;
			reset();
		}
	}
</script>

<div
	role="presentation"
	class="overflow-x-clip"
	ontouchstart={begin}
	ontouchmove={move}
	ontouchend={finish}
	ontouchcancel={reset}
>
	<a href="#contenido" class="skip-link">Saltar al contenido</a>

	<div
		id="contenido"
		tabindex="-1"
		class="section-page min-h-dvh"
		class:swipeable={index >= 0}
		bind:this={container}
		bind:clientWidth={width}
		style:--drag={offset ? `${offset * 0.55}px` : undefined}
		class:dragging={offset !== 0}
	>
		<!-- Hidden, always accessible to assistive tech. -->
		<dl class="sr-only">
			<dt>Sesión</dt>
			<dd>{data.user.fullName}</dd>
		</dl>

		{@render children()}
	</div>
</div>

<BottomNav progress={-offset / (width || 1)} />

<style>
	.swipeable {
		touch-action: pan-y pinch-zoom;
	}
	@media (prefers-reduced-motion: no-preference) {
		.section-page {
			transform: translateX(var(--drag));
			transition: transform 160ms ease-out;
		}
		.dragging {
			transition: none;
		}
	}
</style>
